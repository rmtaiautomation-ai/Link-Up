"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { describeActionError, type ActionResult } from "@/lib/members/errors";

export async function markMfaEnrolled(): Promise<ActionResult> {
  const supabase = await createClient();

  const { error } = await supabase.rpc("mark_mfa_enrolled");

  if (error) {
    return { ok: false, error: describeActionError(error, "Failed to mark MFA as enrolled.") };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
