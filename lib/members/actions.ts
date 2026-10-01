"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/auth/access";
import { describeActionError, type ActionResult } from "./errors";

/**
 * Member management actions — Module 2 preview.
 *
 * Every one of these goes through the SAME session-bound client the rest of the app
 * uses, never the service-role key. RLS decides whether the row can be touched at all;
 * migration 09's trigger decides whether THIS column may be touched by THIS caller. If
 * either says no, the update simply matches zero rows or the insert is refused — this
 * layer adds no authorization logic of its own, on purpose. A button being visible is
 * not a permission grant; the database is still the only thing that decides.
 *
 * Each successful action also calls log_audit() — the same SECURITY DEFINER function
 * Phase 3 already proved cannot be forged by an outsider or pointed at another
 * organization. Without this, every privileged action Module 2 performs would be
 * invisible to the audit log the permission catalog already promises
 * (org.view_audit_log exists, but nothing was writing to it from the app itself).
 */

export async function changeMemberRole(memberId: string, role: OrgRole): Promise<ActionResult> {
  const supabase = await createClient();

  if (role === 'administrator' || role === 'primary_admin') {
    const { data: targetData } = await supabase
      .from('org_members')
      .select('mfa_enrolled_at')
      .eq('id', memberId)
      .single();
      
    if (!targetData?.mfa_enrolled_at) {
      return { ok: false, error: 'This user must enroll in 2FA before they can be promoted to an Administrator role.' };
    }
  }
  const { data, error } = await supabase
    .from("org_members")
    .update({ role })
    .eq("id", memberId)
    .select("id, org_id")
    .single();

  // RLS/the trigger can refuse silently (zero rows affected, PGRST116 from .single())
  // rather than raising — either way, nothing changed and nothing is logged.
  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That role change was not permitted.") };
  }

  await supabase.rpc("log_audit", {
    p_org_id: data.org_id,
    p_action: "member.role_changed",
    p_target_type: "org_member",
    p_target_id: memberId,
    p_metadata: { role },
  });

  revalidatePath("/members");
  return { ok: true };
}

export async function setMemberStatus(
  memberId: string,
  status: "active" | "suspended",
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_members")
    .update({ status })
    .eq("id", memberId)
    .select("id, org_id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That status change was not permitted.") };
  }

  await supabase.rpc("log_audit", {
    p_org_id: data.org_id,
    p_action: status === "suspended" ? "member.suspended" : "member.activated",
    p_target_type: "org_member",
    p_target_id: memberId,
  });

  revalidatePath("/members");
  return { ok: true };
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  const supabase = await createClient();
  // A soft delete: DELETE is revoked from every application role, on every business
  // table, everywhere in this schema. removed_at is the only way a membership ends.
  const { data, error } = await supabase
    .from("org_members")
    .update({ removed_at: new Date().toISOString() })
    .eq("id", memberId)
    .select("id, org_id")
    .single();

  if (error || !data) {
    return { ok: false, error: describeActionError(error, "That removal was not permitted.") };
  }

  await supabase.rpc("log_audit", {
    p_org_id: data.org_id,
    p_action: "member.removed",
    p_target_type: "org_member",
    p_target_id: memberId,
  });

  revalidatePath("/members");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Member Permissions (Module 9 & Module 10)
// ---------------------------------------------------------------------------
export async function getMemberPermissions(memberId: string): Promise<Record<string, boolean>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("member_permissions")
    .select("permission_key, granted")
    .eq("org_member_id", memberId);

  if (error || !data) return {};
  const perms: Record<string, boolean> = {};
  for (const row of data) {
    perms[row.permission_key] = row.granted;
  }
  return perms;
}

export async function updateMemberPermissions(
  memberId: string,
  permissions: Record<string, boolean>,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, error: "Not authenticated" };

  const { data: member, error: memberErr } = await supabase
    .from("org_members")
    .select("id, org_id")
    .eq("id", memberId)
    .single();

  if (memberErr || !member) {
    return { ok: false, error: "Member not found" };
  }

  const rows = Object.entries(permissions).map(([permission_key, granted]) => ({
    org_member_id: memberId,
    permission_key,
    granted,
    granted_by: user.id,
    granted_at: new Date().toISOString(),
  }));

  if (rows.length > 0) {
    const { error: upsertErr } = await supabase
      .from("member_permissions")
      .upsert(rows, { onConflict: "org_member_id,permission_key" });

    if (upsertErr) {
      return { ok: false, error: describeActionError(upsertErr, "Failed to update permissions.") };
    }
  }

  await supabase.rpc("log_audit", {
    p_org_id: member.org_id,
    p_action: "member.permissions_updated",
    p_target_type: "org_member",
    p_target_id: memberId,
    p_metadata: { permissions },
  });

  revalidatePath("/members");
  return { ok: true };
}
