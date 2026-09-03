"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { describeActionError, type ActionResult } from "@/lib/members/errors";

/**
 * Team lifecycle actions — Module 3 (spec §13–§16).
 *
 * Same rules as lib/members/*: the session-bound client only (never the service-role
 * key), RLS plus the teams column-permission trigger decide what is allowed, only
 * SQLSTATE 42501 messages are surfaced to the person, every success writes an audit
 * entry through log_audit(), and the affected paths are revalidated so the list and
 * detail pages do not go stale.
 *
 * createTeam is the one that needs an org_id to insert. It reads that from the caller's
 * own getAccessState() on the server — never from an argument the client could set.
 */

const TeamName = z
  .string()
  .trim()
  .min(1, "Enter a team name.")
  .max(80, "Keep the team name under 80 characters.");

/** A stable, unique slug derived once at creation. Rename never touches it (spec §14). */
function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  return base ? `${base}-${suffix}` : `team-${suffix}`;
}

export async function createTeam(name: string): Promise<ActionResult> {
  const parsed = TeamName.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a valid team name." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .insert({ org_id: access.membership.orgId, name: parsed.data, slug: slugify(parsed.data) })
    .select("id")
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: describeActionError(error, "You do not have permission to create a team."),
    };
  }

  await supabase.rpc("log_audit", {
    p_org_id: access.membership.orgId,
    p_action: "team.created",
    p_target_type: "team",
    p_target_id: data.id,
    p_metadata: { name: parsed.data },
  });

  revalidatePath("/teams");
  return { ok: true };
}

export async function renameTeam(teamId: string, name: string): Promise<ActionResult> {
  const parsedId = z.uuid().safeParse(teamId);
  const parsedName = TeamName.safeParse(name);
  if (!parsedId.success) return { ok: false, error: "That team could not be found." };
  if (!parsedName.success) {
    return { ok: false, error: parsedName.error.issues[0]?.message ?? "Enter a valid team name." };
  }

  const supabase = await createClient();
  // name only — never slug. The team keeps its internal id and slug forever (spec §14),
  // and the column trigger refuses a slug change from anyone regardless.
  const { data, error } = await supabase
    .from("teams")
    .update({ name: parsedName.data })
    .eq("id", parsedId.data)
    .select("id, org_id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That rename was not permitted.") };
  }

  await supabase.rpc("log_audit", {
    p_org_id: data.org_id,
    p_action: "team.renamed",
    p_target_type: "team",
    p_target_id: data.id,
    p_metadata: { name: parsedName.data },
  });

  revalidatePath("/teams");
  revalidatePath(`/teams/${parsedId.data}`);
  return { ok: true };
}

/** Archive and restore are the same UPDATE on `archived_at`, gated by `teams.archive`. */
async function setArchived(
  teamId: string,
  archivedAt: string | null,
  action: "team.archived" | "team.restored",
): Promise<ActionResult> {
  const parsedId = z.uuid().safeParse(teamId);
  if (!parsedId.success) return { ok: false, error: "That team could not be found." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teams")
    .update({ archived_at: archivedAt })
    .eq("id", parsedId.data)
    .select("id, org_id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That was not permitted.") };
  }

  await supabase.rpc("log_audit", {
    p_org_id: data.org_id,
    p_action: action,
    p_target_type: "team",
    p_target_id: data.id,
  });

  revalidatePath("/teams");
  revalidatePath(`/teams/${parsedId.data}`);
  return { ok: true };
}

export async function archiveTeam(teamId: string): Promise<ActionResult> {
  return setArchived(teamId, new Date().toISOString(), "team.archived");
}

export async function restoreTeam(teamId: string): Promise<ActionResult> {
  return setArchived(teamId, null, "team.restored");
}
