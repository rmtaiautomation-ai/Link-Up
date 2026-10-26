import "server-only";
import { randomUUID } from "node:crypto";
import { readGuestBooking, guestMeetingView } from "./guest";
import { generateJaasJwt } from "./jaas-jwt";
import { dailyClientMeetingSelected } from "@/lib/daily/selection";
import { createAdminClient } from "@/lib/supabase/admin";

/** Every conference render rechecks this booking's admission before minting credentials. */
export async function getGuestConferenceAccess(bookingUid: string) {
  try {
    const meeting = await readGuestBooking(bookingUid);
    if (!meeting || guestMeetingView(meeting).status !== "in_progress") {
      return { ok: false as const, error: "You must be admitted to an available meeting before joining." };
    }
    const name = guestMeetingView(meeting).clientName;
    if (await dailyClientMeetingSelected(createAdminClient(), meeting.org_id, meeting.id)) {
      const latest = await readGuestBooking(bookingUid);
      if (!latest || latest.id !== meeting.id || latest.org_id !== meeting.org_id || guestMeetingView(latest).status !== "in_progress") {
        return { ok: false as const, error: "This meeting is no longer available." };
      }
      return { ok: true as const, roomId: meeting.room_id, jwt: null, displayName: name,
        dailyEndpoint: `/api/guest/meetings/${encodeURIComponent(bookingUid)}/conference` };
    }
    const jwt = generateJaasJwt({ roomId: meeting.room_id, ttlSeconds: 600,
      user: { id: `guest-${randomUUID()}`, name, email: "", isModerator: false, isGuest: true } });
    // Never silently put the client on a different provider when JaaS is misconfigured.
    if (process.env.NEXT_PUBLIC_JAAS_APP_ID && !jwt) {
      return { ok: false as const, error: "The meeting service is unavailable. Please contact the organizer." };
    }
    // Re-read after signing so an end/cancel racing credential generation is caught.
    const latest = await readGuestBooking(bookingUid);
    if (!latest || guestMeetingView(latest).status !== "in_progress" || latest.room_id !== meeting.room_id) {
      return { ok: false as const, error: "This meeting is no longer available." };
    }
    return { ok: true as const, roomId: meeting.room_id, jwt, displayName: name };
  } catch { return { ok: false as const, error: "Could not connect to the meeting. Please try again." }; }
}
