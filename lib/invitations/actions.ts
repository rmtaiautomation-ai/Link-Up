"use server";

import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";
import { revalidatePath } from "next/cache";

/**
 * Generate a new invitation (either by email or just as a link).
 * If email is provided, it should ideally send an email (we'll mock/log for now).
 */
export async function createInvitation(data: {
  email: string;
  role: string;
  teamId?: string | null;
}) {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    throw new Error("Unauthorized");
  }

  // Double check permission
  if (!access.membership.permissions.includes("members.invite")) {
    throw new Error("You do not have permission to invite members.");
  }

  const supabase = await createClient();

  // Generate a random token
  const token = crypto.randomUUID();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiration

  const { error } = await supabase
    .from("invitations")
    .insert({
      org_id: access.membership.orgId,
      email: data.email,
      token,
      role: data.role,
      team_id: data.teamId || null,
      created_by: access.viewer.userId,
      expires_at: expiresAt.toISOString(),
    })
    .select("id, token")
    .single();

  if (error) {
    throw new Error("Failed to create invitation: " + error.message);
  }

  revalidatePath("/people");
  
  // In a real environment, send an email here using Resend/SendGrid.
  // Return the link capability only to the authorized caller; never log the token.
  
  return { token };
}

export async function revokeInvitation(invitationId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    throw new Error("Unauthorized");
  }

  // Must have invite permission to revoke (or specific admin permission)
  if (!access.membership.permissions.includes("members.invite")) {
    throw new Error("You do not have permission to revoke invitations.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", invitationId);

  if (error) {
    throw new Error("Failed to revoke invitation");
  }

  revalidatePath("/people");
}

export async function acceptInvitation(token: string) {
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("Invalid invitation token.");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("You must be signed in to accept an invitation.");

  // The database locks and validates the invitation, verifies the recipient,
  // creates memberships, and consumes the token in one transaction.
  const { error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error) {
    throw new Error("This invitation could not be accepted. Check the account, expiry, and invitation status.");
  }
  revalidatePath("/", "layout");
  return { success: true };
}
