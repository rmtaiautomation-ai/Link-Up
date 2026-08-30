"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/lib/auth/access";

/**
 * Member management actions — Module 2 preview.
 *
 * Every one of these goes through the SAME session-bound client the rest of the app
 * uses, never the service-role key. RLS decides whether the row can be touched at all;
 * migration 09's trigger decides whether THIS column may be touched by THIS caller. If
 * either says no, the update simply matches zero rows or the insert is refused — this
 * layer adds no authorization logic of its own, on purpose. A button being visible is
 * not a permission grant; the database is still the only thing that decides.
 */

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function changeMemberRole(memberId: string, role: OrgRole): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("org_members")
    .update({ role })
    .eq("id", memberId)
    .select("id");

  if (error) return { ok: false, error: error.message };
  // RLS/the trigger can refuse silently (zero rows affected) rather than raising.
  if (!data || data.length === 0) {
    return { ok: false, error: "That role change was not permitted." };
  }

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
    .select("id");

  if (error) return { ok: false, error: error.message };
  if (!data || data.length === 0) {
    return { ok: false, error: "That status change was not permitted." };
  }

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
    .select("id");

  if (error) return { ok: false, error: error.message };
  if (!data || data.length === 0) {
    return { ok: false, error: "That removal was not permitted." };
  }

  revalidatePath("/members");
  return { ok: true };
}
