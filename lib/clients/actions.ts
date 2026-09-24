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
    author_id: access.membership.userId,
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
      author_id: access.membership.userId,
      text: text
    });

  if (error) {
    console.error("Error adding note:", error);
    return { ok: false, error: "Failed to add note" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.membership.userId,
    type: "note_added"
  });

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}

/**
 * Add a Follow-Up Task
 */
export async function addFollowUp(clientId: string, title: string, dueDate: string, assignedToId: string) {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "Unauthorized" };

  const supabase = await createClient();

  const { error } = await supabase
    .from("client_follow_ups")
    .insert({
      client_id: clientId,
      title: title,
      due_date: dueDate,
      assigned_to_id: assignedToId,
      status: "not_started"
    });

  if (error) {
    console.error("Error adding follow up:", error);
    return { ok: false, error: "Failed to add follow up task" };
  }

  // Record activity
  await supabase.from("client_activities").insert({
    client_id: clientId,
    author_id: access.membership.userId,
    type: "follow_up_created",
    details: { title }
  });

  // Create a notification for the assigned user (if it's not the creator themselves)
  if (assignedToId !== access.membership.userId) {
    await supabase.from("notifications").insert({
      org_id: access.membership.orgId,
      user_id: assignedToId,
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
    author_id: access.membership.userId,
    type: "follow_up_updated",
    details: { status }
  });

  revalidatePath(`/meetings/clients/${clientId}`);
  return { ok: true };
}
