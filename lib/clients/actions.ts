"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";

/**
 * Archive a client
 */
export async function archiveClient(clientId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  // Only Admin or above can archive (per typical rules, or authorized users).
  // The requirements say "However, an authorized Administrator should be able to: Archive Client"
  if (access.membership.role !== "primary_admin" && access.membership.role !== "administrator") {
    return { ok: false, error: "Only administrators can archive clients" };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ is_archived: true })
    .eq("id", clientId)
    .eq("org_id", access.membership.orgId);

  if (error) {
    console.error("Error archiving client:", error);
    return { ok: false, error: "Failed to archive client" };
  }

  revalidatePath("/meetings/clients");
  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Restore a client
 */
export async function restoreClient(clientId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  if (access.membership.role !== "primary_admin" && access.membership.role !== "administrator") {
    return { ok: false, error: "Only administrators can restore clients" };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ is_archived: false })
    .eq("id", clientId)
    .eq("org_id", access.membership.orgId);

  if (error) {
    console.error("Error restoring client:", error);
    return { ok: false, error: "Failed to restore client" };
  }

  revalidatePath("/meetings/clients");
  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Update Client Pipeline / Outcome
 */
export async function updateClientStatus(clientId: string, pipelineStage: string, outcome: string | null) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ 
      pipeline_stage: pipelineStage, 
      outcome: outcome,
      last_activity_at: new Date().toISOString()
    })
    .eq("id", clientId)
    .eq("org_id", access.membership.orgId);

  if (error) {
    console.error("Error updating client status:", error);
    return { ok: false, error: "Failed to update client status" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.viewer.userId,
    type: "pipeline_updated",
    details: { pipelineStage, outcome }
  });

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Add an Internal Note
 */
export async function addClientNote(clientId: string, text: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  const supabase = await createClient();

  const { error } = await supabase
    .from("client_notes")
    .insert({
      client_id: clientId,
      author_id: access.viewer.userId,
      text: text
    });

  if (error) {
    console.error("Error adding note:", error);
    return { ok: false, error: "Failed to add note" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.viewer.userId,
    type: "note_added"
  });

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Add a Follow-Up Task
 */
export async function addFollowUp(clientId: string, title: string, dueDate: string, assignedToId?: string | null) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  const supabase = await createClient();

  let finalAssignedToId = assignedToId;

  if (!finalAssignedToId) {
    // 1. Try to find the responsible person from the most recent meeting
    const { data: recentMeeting } = await supabase
      .from("meetings")
      .select("created_by")
      .eq("client_id", clientId)
      .order("starts_at", { ascending: false })
      .limit(1)
      .single();
      
    if (recentMeeting?.created_by) {
      finalAssignedToId = recentMeeting.created_by;
    } else {
      // 2. Try to find the responsible team's fallback
      const { data: client } = await supabase
        .from("clients")
        .select("responsible_team_id")
        .eq("id", clientId)
        .single();
        
      if (client?.responsible_team_id) {
        // Fallback to team leader or member
        const { data: teamMember } = await supabase
          .from("team_members")
          .select("user_id")
          .eq("team_id", client.responsible_team_id)
          .order("team_role", { ascending: true }) // 'leader' comes before 'member' alphabetically
          .limit(1)
          .single();
          
        if (teamMember?.user_id) {
          finalAssignedToId = teamMember.user_id;
        }
      }
    }
    
    // 3. Absolute fallback
    if (!finalAssignedToId) {
      finalAssignedToId = access.viewer.userId;
    }
  }

  const { error } = await supabase
    .from("client_follow_ups")
    .insert({
      client_id: clientId,
      title: title,
      due_date: dueDate,
      assigned_to_id: finalAssignedToId,
      status: "not_started"
    });

  if (error) {
    console.error("Error adding follow up:", error);
    return { ok: false, error: "Failed to add follow up task" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.viewer.userId,
    type: "follow_up_created",
    details: { title }
  });

  if (finalAssignedToId !== access.viewer.userId) {
    await supabase.from("notifications").insert({
      org_id: access.membership.orgId,
      user_id: finalAssignedToId,
      kind: "follow_up",
      title: "New Task Assigned",
      body: `You were assigned a new follow-up: ${title}`,
      related_type: "client",
      related_id: clientId,
    });
  }

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Update Follow-up Status
 */
export async function updateFollowUpStatus(clientId: string, followUpId: string, status: "not_started" | "in_progress" | "completed" | "cancelled") {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  const supabase = await createClient();

  const updateData: any = { status };
  if (status === "completed") {
    updateData.completed_at = new Date().toISOString();
  } else {
    updateData.completed_at = null;
  }

  const { error } = await supabase
    .from("client_follow_ups")
    .update(updateData)
    .eq("id", followUpId)
    .eq("client_id", clientId); // ensures it belongs to this client

  if (error) {
    console.error("Error updating follow up:", error);
    return { ok: false, error: "Failed to update follow up status" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.viewer.userId,
    type: "follow_up_updated",
    details: { status }
  });

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Update Follow-up Assignee
 */
export async function updateFollowUpAssignee(clientId: string, followUpId: string, assignedToId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  // Note: an authorized user could mean someone who is a team leader or admin,
  // but row-level security handles the baseline protections.
  // In a stricter app we might check `can('manage_clients')`.

  const supabase = await createClient();

  const { error } = await supabase
    .from("client_follow_ups")
    .update({ assigned_to_id: assignedToId })
    .eq("id", followUpId)
    .eq("client_id", clientId);

  if (error) {
    console.error("Error updating follow up assignee:", error);
    return { ok: false, error: "Failed to update follow up assignee" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.viewer.userId,
    type: "follow_up_reassigned",
    details: { assignedToId }
  });

  // Create a notification for the assigned user
  if (assignedToId !== access.viewer.userId) {
    await supabase.from("notifications").insert({
      org_id: access.membership.orgId,
      user_id: assignedToId,
      kind: "follow_up",
      title: "Task Reassigned to You",
      body: `A follow-up task was reassigned to you.`,
      related_type: "client",
      related_id: clientId,
    });
  }

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}
