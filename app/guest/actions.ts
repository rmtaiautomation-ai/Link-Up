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
  if (!email || typeof email !== "string" || !email.trim()) {
    return { ok: false, error: "Please enter a valid email address" };
  }

  const cleanEmail = email.trim().toLowerCase();
  const supabase = createAdminClient();

  // 1. Find client by case-insensitive email
  const { data: clients, error: clientErr } = await supabase
    .from("clients")
    .select("id")
    .ilike("email", cleanEmail);

  if (clientErr || !clients || clients.length === 0) {
    return {
      ok: false,
      error: "No booking found with this email. Please verify the email used during booking, or check your confirmation email for the direct link.",
    };
  }

  const clientIds = clients.map((c) => c.id);

  // 2. Query non-terminal meetings for this client
  const { data: meetings, error: meetingsErr } = await supabase
    .from("meetings")
    .select("id, booking_uid, status, starts_at, ends_at")
    .in("client_id", clientIds)
    .in("status", ["scheduled", "waiting", "in_progress", "active"]);

  if (meetingsErr || !meetings || meetings.length === 0) {
    return {
      ok: false,
      error: "No active or upcoming meetings found for this email. Check your calendar invite for the direct meeting link.",
    };
  }

  // 3. Smart meeting selection hierarchy:
  // - Priority 1: Meeting already waiting or in progress right now
  const liveMeeting = meetings.find((m) => m.status === "in_progress" || m.status === "waiting");
  if (liveMeeting && liveMeeting.booking_uid) {
    return { ok: true, bookingUid: liveMeeting.booking_uid };
  }

  // - Priority 2: Meeting scheduled in the active window (from 30 mins before start to 2 hours after)
  const now = Date.now();
  const activeWindowMeetings = meetings.filter((m) => {
    if (!m.starts_at) return false;
    const start = new Date(m.starts_at).getTime();
    const end = m.ends_at ? new Date(m.ends_at).getTime() : start + 60 * 60 * 1000;
    return now >= start - 30 * 60 * 1000 && now <= end + 2 * 60 * 60 * 1000;
  });

  if (activeWindowMeetings.length > 0) {
    activeWindowMeetings.sort((a, b) => {
      const distA = Math.abs(new Date(a.starts_at).getTime() - now);
      const distB = Math.abs(new Date(b.starts_at).getTime() - now);
      return distA - distB;
    });
    const firstActive = activeWindowMeetings[0];
    if (firstActive?.booking_uid) {
      return { ok: true, bookingUid: firstActive.booking_uid };
    }
  }

  // - Priority 3: Upcoming meetings in the future, starting soonest (starts_at ASC)
  const upcomingMeetings = meetings
    .filter((m) => m.starts_at && new Date(m.starts_at).getTime() >= now)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  const firstUpcoming = upcomingMeetings[0];
  if (firstUpcoming?.booking_uid) {
    return { ok: true, bookingUid: firstUpcoming.booking_uid };
  }

  // - Fallback: Any meeting with a valid booking_uid
  const anyValid = meetings.find((m) => Boolean(m.booking_uid));
  if (anyValid && anyValid.booking_uid) {
    return { ok: true, bookingUid: anyValid.booking_uid };
  }

  return { ok: false, error: "No active meeting found for this email" };
}
