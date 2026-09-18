"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function guestArriveAtMeeting(bookingUid: string) {
  if (!bookingUid || typeof bookingUid !== "string") {
    return { ok: false, error: "Invalid booking UID" };
  }

  const supabase = createAdminClient();

  // Find the meeting
  const { data: meeting, error } = await supabase
    .from("meetings")
    .select("id, status, org_id, team_id, client:clients(name, company_name)")
    .eq("booking_uid", bookingUid)
    .single();

  if (error || !meeting) {
    return { ok: false, error: "Meeting not found" };
  }

  // Update status to waiting if it was scheduled
  if (meeting.status === "scheduled") {
    await supabase
      .from("meetings")
      .update({ status: "waiting" })
      .eq("id", meeting.id);
    
    // Notify team
    // Find Team Members if team is assigned
    const usersToNotify = new Set<string>();
    if (meeting.team_id) {
      const { data: teamMembers } = await supabase
        .from("team_members")
        .select("user_id")
        .eq("team_id", meeting.team_id)
        .is("removed_at", null);
      if (teamMembers) {
        for (const m of teamMembers) {
          usersToNotify.add(m.user_id);
        }
      }
    }
    
    const { data: adminMembers } = await supabase
        .from("org_members")
        .select("user_id")
        .eq("org_id", meeting.org_id)
        .eq("role", "primary_admin")
        .is("removed_at", null);

    if (adminMembers) {
      for (const m of adminMembers) {
        usersToNotify.add(m.user_id);
      }
    }

    const clientData = meeting.client as unknown as { name: string; company_name: string | null };
    const notifications = Array.from(usersToNotify).map((userId) => ({
      org_id: meeting.org_id,
      user_id: userId,
      kind: "client_waiting",
      title: "Client is waiting",
      body: `${clientData?.name || "Client"} ${clientData?.company_name ? `— ${clientData.company_name}` : ""} is waiting`,
      related_type: "meeting",
      related_id: meeting.id,
    }));

    if (notifications.length > 0) {
      await supabase.from("notifications").insert(notifications);
    }
  }

  return { ok: true, meetingId: meeting.id, status: meeting.status === "scheduled" ? "waiting" : meeting.status };
}

export async function lookupMeetingByEmail(email: string) {
  const supabase = createAdminClient();
  const { data: client } = await supabase
    .from("clients")
    .select("id")
    .eq("email", email)
    .single();

  if (!client) {
    return { ok: false, error: "No client found with this email" };
  }

  // Find most recent/upcoming meeting
  const { data: meetings } = await supabase
    .from("meetings")
    .select("booking_uid")
    .eq("client_id", client.id)
    .in("status", ["scheduled", "waiting", "in_progress", "active"])
    .order("starts_at", { ascending: false })
    .limit(1);

  if (!meetings || meetings.length === 0) {
    return { ok: false, error: "No upcoming meetings found for this email" };
  }

  return { ok: true, bookingUid: meetings[0]!.booking_uid };
}
