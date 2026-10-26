import "server-only";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canAccessMeeting, type MeetingAccessRow } from "@/lib/meetings/access";
import { readGuestBooking, guestMeetingView } from "@/lib/meetings/guest";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import type { MeetingStatus } from "@/lib/meetings/types";
import { DailyError } from "./api";
import { dailyTokensEnabled, issueDailyJoin } from "./tokens";
import { ensureDailyRoom, type DailyReservation } from "./rooms";
import { dailyClientMeetingSelected, dailyMemberMeetingSelected } from "./selection";

class AccessError extends Error {
  constructor(public readonly status: number) { super("Meeting access is unavailable."); }
}
type MemberMeeting = MeetingAccessRow & {
  status: MeetingStatus; ended_at: string | null; starts_at: string | null;
  ends_at: string | null; created_at: string; last_activity_at: string | null;
};

function response(body: unknown, status: number, retry = false) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", ...(retry ? { "Retry-After": "15" } : {}),
  } });
}

async function validateRequest(request: Request) {
  const origin = request.headers.get("origin");
  // An explicit canonical HTTPS origin supports a TLS-terminating reverse proxy.
  // Never trust arbitrary forwarded host/proto headers or a wildcard origin.
  let expectedOrigin = new URL(request.url).origin;
  const configured = process.env.DAILY_CONFERENCE_PUBLIC_ORIGIN?.trim();
  if (configured) {
    const canonical = new URL(configured);
    if (canonical.protocol !== "https:" || canonical.origin !== configured || canonical.username || canonical.password) throw new DailyError("configuration");
    expectedOrigin = canonical.origin;
  }
  if (origin && origin !== expectedOrigin) throw new AccessError(403);
  // No browser-controlled room names, roles, generations or provider properties.
  if (request.body) {
    const reader = request.body.getReader();
    let size = 0;
    const parts: Uint8Array[] = [];
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > 1024) { await reader.cancel(); throw new AccessError(413); }
      parts.push(part.value);
    }
    const raw = Buffer.concat(parts).toString("utf8").trim();
    if (raw) {
      try { if (!z.object({}).strict().safeParse(JSON.parse(raw)).success) throw new Error(); }
      catch { throw new AccessError(400); }
    }
  }
}

function preparedResponse(room: DailyReservation) {
  // Phase 3 adds participant tokens; Phase 2 returns no usable join credential.
  return response({ provider: "daily", status: "ready", joinReady: false,
    roomId: room.provider_room_id, roomName: room.room_name, roomUrl: room.room_url }, 202);
}

function errorResponse(error: unknown) {
  if (error instanceof AccessError) return response({ error: error.message }, error.status);
  if (error instanceof DailyError) {
    const status = error.code === "backoff" ? 429 : error.code === "busy" || error.code === "conflict" ? 409 :
      error.code === "unavailable" ? 410 : 503;
    return response({ error: error.message, code: error.code }, status, [429, 409, 503].includes(status));
  }
  return response({ error: "The meeting service is unavailable. Please try again." }, 503);
}

export async function memberDailyConference(request: Request, meetingId: string) {
  try {
    await validateRequest(request);
    if (!z.uuid().safeParse(meetingId).success) throw new AccessError(400);
    const access = await getAccessState();
    if (access.kind !== "allowed") throw new AccessError(access.kind === "signed-out" ? 401 : 403);
    const db = await createClient();
    const authorize = async () => {
      // Fresh membership also catches a removal racing provider HTTP and cached access.
      const [membership, found] = await Promise.all([
        db.from("org_members").select("user_id,role")
          .eq("org_id", access.membership.orgId).eq("user_id", access.viewer.userId).eq("status", "active")
          .is("removed_at", null).maybeSingle(),
        db.from("meetings")
          .select("id,org_id,meeting_type,team_id,host_id,status,ended_at,starts_at,ends_at,created_at,last_activity_at")
          .eq("id", meetingId).maybeSingle(),
      ]);
      if (membership.error || !membership.data) throw new AccessError(403);
      const role = z.enum(["primary_admin", "administrator", "team_leader", "team_member"]).safeParse(membership.data.role);
      if (!role.success) throw new AccessError(403);
      const meeting = found.data as MemberMeeting | null;
      if (found.error || !meeting || !await canAccessMeeting(db, meeting, access.viewer, { ...access.membership, role: role.data })) throw new AccessError(404);
      const state = getMeetingDisplayStatus({ status: meeting.status, endedAt: meeting.ended_at,
        startsAt: meeting.starts_at, endsAt: meeting.ends_at, createdAt: meeting.created_at, lastActivityAt: meeting.last_activity_at });
      if (["past", "ended", "cancelled", "missed", "declined", "pending"].includes(state) || meeting.ended_at) throw new AccessError(410);
      if (meeting.meeting_type === "call" && meeting.status === "ringing" && meeting.host_id !== access.viewer.userId) throw new AccessError(409);
      return meeting;
    };
    const meeting = await authorize();
    if (!await dailyMemberMeetingSelected(db, meeting.org_id, meeting.id, meeting)) throw new AccessError(404);
    if (dailyTokensEnabled()) {
      return response(await issueDailyJoin(createAdminClient(), meeting.org_id, meeting.id,
        { kind: "member", identity: access.viewer.userId, displayName: access.viewer.fullName ?? "Team member" }, authorize), 200);
    }
    const room = await ensureDailyRoom(createAdminClient(), meeting.org_id, meeting.id);
    await authorize();
    return preparedResponse(room);
  } catch (error) { return errorResponse(error); }
}

export async function guestDailyConference(request: Request, bookingUid: string) {
  try {
    await validateRequest(request);
    const authorize = async () => {
      const meeting = await readGuestBooking(bookingUid);
      if (!meeting || guestMeetingView(meeting).status !== "in_progress") throw new AccessError(404);
      return meeting;
    };
    const meeting = await authorize();
    if (!await dailyClientMeetingSelected(createAdminClient(), meeting.org_id, meeting.id)) throw new AccessError(404);
    const reauthorize = async () => {
      const latest = await authorize();
      if (latest.id !== meeting.id || latest.org_id !== meeting.org_id) throw new AccessError(404);
      return latest;
    };
    if (dailyTokensEnabled()) {
      return response(await issueDailyJoin(createAdminClient(), meeting.org_id, meeting.id,
        { kind: "guest", identity: bookingUid, displayName: guestMeetingView(meeting).clientName }, reauthorize), 200);
    }
    const room = await ensureDailyRoom(createAdminClient(), meeting.org_id, meeting.id);
    await reauthorize();
    return preparedResponse(room);
  } catch (error) { return errorResponse(error); }
}
