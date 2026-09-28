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

  const { data: inv, error } = await supabase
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
  console.log(`[Email Mock] Sent invite to ${data.email}. Link: /invite?token=${token}`);
  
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
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("You must be signed in to accept an invitation.");
  }

  // Fetch the invitation
  const { data: inv, error } = await supabase
    .from("invitations")
    .select("*")
    .eq("token", token)
    .single();

  if (error || !inv) {
    throw new Error("Invalid invitation token.");
  }

  if (inv.revoked_at) {
    throw new Error("This invitation has been revoked.");
  }

  if (new Date(inv.expires_at) < new Date()) {
    throw new Error("This invitation has expired.");
  }

  if (inv.accepted_at) {
    throw new Error("This invitation has already been accepted.");
  }

  // Mark as accepted
  const { error: updateError } = await supabase
    .from("invitations")
    .update({ accepted_at: new Date().toISOString() })
    .eq("id", inv.id);

  if (updateError) {
    throw new Error("Failed to accept invitation.");
  }

  // Call the database function or directly insert into org_members
  // We'll just insert into org_members to grant access.
  const { error: memberError } = await supabase
    .from("org_members")
    .insert({
      org_id: inv.org_id,
      user_id: user.id,
      role: inv.role,
      status: "active",
      joined_at: new Date().toISOString(),
    });

  if (memberError) {
    // If it violates unique constraint, they are already a member
    if (memberError.code === '23505') {
      // Do nothing, they are already in the org.
    } else {
      throw new Error("Failed to add you to the organization.");
    }
  }

  // If a team was assigned, add them to the team
  if (inv.team_id) {
    const { error: teamError } = await supabase
      .from("team_members")
      .insert({
        team_id: inv.team_id,
        user_id: user.id,
        team_role: "member",
        joined_at: new Date().toISOString(),
      });
      
    if (teamError && teamError.code !== '23505') {
       // Log but don't fail the whole flow if team assignment fails
       console.error("Failed to assign team: ", teamError);
    }
  }

  return { success: true };
}
