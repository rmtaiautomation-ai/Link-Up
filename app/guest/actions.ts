"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { guestBookingStatus, isGuestBookingAvailable, type GuestLookupResult, type GuestResult } from "@/lib/meetings/guest-state";
import { readGuestBooking, guestMeetingView } from "@/lib/meetings/guest";

export async function guestArriveAtMeeting(bookingUid: string): Promise<GuestResult> {
  try {
    const meeting = await readGuestBooking(bookingUid);
    if (!meeting) return { ok: false, error: "Meeting not found. Check your booking link." };
    const view = guestMeetingView(meeting);
    if (view.status !== "scheduled") return { ok: true, meeting: view };
    const supabase = createAdminClient();
    // Compare-and-set: concurrent admission/end/cancel/reschedule cannot be overwritten.
    let update = supabase.from("meetings").update({ status: "waiting" })
      .eq("id", meeting.id).eq("status", "scheduled").is("ended_at", null);
    update = meeting.ends_at ? update.eq("ends_at", meeting.ends_at).gt("ends_at", new Date().toISOString()) : update.is("ends_at", null);
    update = meeting.starts_at ? update.eq("starts_at", meeting.starts_at) : update.is("starts_at", null);
    if (!meeting.ends_at) update = update.gt("starts_at", new Date(Date.now() - 3600000).toISOString());
    const { data, error } = await update.select("id").maybeSingle();
    if (error) return { ok: false, error: "Could not enter the waiting room. Please try again." };
    if (!data) {
      const latest = await readGuestBooking(bookingUid);
      if (!latest) return { ok: false, error: "This booking is no longer available." };
      const latestView = guestMeetingView(latest);
      return latestView.status === "scheduled"
        ? { ok: false, error: "The booking changed. Refresh and try again." }
        : { ok: true, meeting: latestView };
    }
    // Only the successful transition sends notifications; delivery cannot undo arrival.
    try {
      const { data: admins } = await supabase.from("org_members").select("user_id")
        .eq("org_id", meeting.org_id).in("role", ["primary_admin", "administrator"])
        .eq("status", "active").is("removed_at", null);
      const { data: members } = meeting.team_id
        ? await supabase.from("team_members").select("user_id").eq("team_id", meeting.team_id).is("removed_at", null)
        : { data: [] };
      const recipients = [...new Set([...(admins ?? []), ...(members ?? [])].map((member) => member.user_id))];
      if (recipients.length) {
        const { error: notificationError } = await supabase.from("notifications").insert(recipients.map((userId) => ({
          org_id: meeting.org_id, user_id: userId, kind: "client_waiting", title: "Client is waiting",
          body: `${view.clientName} is waiting`, related_type: "meeting", related_id: meeting.id,
          event_id: `client_waiting:${meeting.id}`,
        })));
        if (notificationError) console.error("Guest arrival notification delivery failed.");
      }
    } catch { console.error("Guest arrival notification delivery failed."); }
    const latest = await readGuestBooking(bookingUid);
    return latest ? { ok: true, meeting: guestMeetingView(latest) } : { ok: false, error: "This booking is no longer available." };
  } catch { return { ok: false, error: "Could not enter the waiting room. Please try again." }; }
}

export async function lookupMeetingByEmail(email: string): Promise<GuestLookupResult> {
  const parsed = z.string().trim().email().safeParse(email);
  if (!parsed.success) return { ok: false, error: "Please enter a valid email address" };
  const cleanEmail = parsed.data.toLowerCase();
  try {
    const supabase = createAdminClient();
    const pattern = cleanEmail.replace(/[\\%_]/g, "\\$&");
    const { data: clients, error: clientError } = await supabase.from("clients")
      .select("id, org_id").ilike("email", pattern);
    if (clientError) return { ok: false, error: "Could not look up your booking. Please try again." };
    if (!clients?.length) return { ok: false, error: "No booking found with this email. Check your confirmation email for the direct link." };
    if (new Set(clients.map((client) => client.org_id)).size !== 1) {
      return { ok: false, error: "Please use the booking-specific link from your confirmation email to choose the correct meeting." };
    }
    const { data: meetings, error } = await supabase.from("meetings")
      .select("id, org_id, booking_uid, status, starts_at, ends_at, ended_at, last_activity_at, title, timezone")
      .in("client_id", clients.map((client) => client.id)).in("status", ["scheduled", "waiting", "in_progress", "active"])
      .eq("meeting_type", "client").eq("org_id", clients[0]!.org_id);
    if (error) return { ok: false, error: "Could not look up your booking. Please try again." };
    const eligible = (meetings ?? []).filter((meeting) => meeting.booking_uid && isGuestBookingAvailable(guestBookingStatus(meeting)))
      .sort((a, b) => (Date.parse(a.starts_at ?? "") || 0) - (Date.parse(b.starts_at ?? "") || 0) || a.id.localeCompare(b.id));
    if (!eligible.length) return { ok: false, error: "No active or upcoming meetings found for this email. Check your confirmation link." };
    if (eligible.length === 1) return { ok: true, bookingUid: eligible[0]!.booking_uid };
    return { ok: true, choices: eligible.map((meeting) => ({ bookingUid: meeting.booking_uid,
      title: meeting.title ?? "Client meeting", startsAt: meeting.starts_at, timezone: meeting.timezone ?? null })) };
  } catch { return { ok: false, error: "Could not look up your booking. Please try again." }; }
}
