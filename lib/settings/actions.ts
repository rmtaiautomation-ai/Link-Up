"use server";
import { createClient } from "@/lib/supabase/server";
import { getAccessState } from "@/lib/auth/access";
import { revalidatePath } from "next/cache";

export async function updateUserPreferences(data: {
  theme?: "light" | "dark" | "system";
  notify_messages?: boolean;
  notify_meetings?: boolean;
  notify_client_bookings?: boolean;
  notify_follow_ups?: boolean;
  meeting_reminder_timing?: number;
}) {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    throw new Error("Unauthorized");
  }

  const supabase = await createClient();
  
  const { error } = await supabase
    .from("user_preferences")
    .upsert({ 
      user_id: access.viewer.userId,
      ...data,
      updated_at: new Date().toISOString()
    });

  if (error) {
    throw new Error("Failed to save preferences");
  }

  revalidatePath("/settings");
  // Also revalidate layout if theme is needed everywhere, but typically 
  // Next.js handles revalidating layout automatically if we revalidate path or we use client state for immediate feedback.
}

export async function toggleIntegration(provider: string, connect: boolean) {
  const access = await getAccessState();
  if (access.kind !== "allowed") {
    throw new Error("Unauthorized");
  }

  // Must have integrations.manage permission
  if (!access.membership.permissions.includes("integrations.manage")) {
    throw new Error("Only administrators can manage integrations");
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("org_integrations")
    .upsert({
      org_id: access.membership.orgId,
      provider,
      is_connected: connect,
      updated_at: new Date().toISOString()
    }, { onConflict: "org_id, provider" });

  if (error) {
    throw new Error("Failed to update integration");
  }

  await supabase.rpc("log_audit", {
    p_org_id: access.membership.orgId,
    p_action: connect ? "integration.connected" : "integration.disconnected",
    p_metadata: { provider },
  });

  revalidatePath("/settings/integrations");
  return { success: true };
}
