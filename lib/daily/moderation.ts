import "server-only";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManageMeeting, type MeetingAccessRow } from "@/lib/meetings/access";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import type { MeetingStatus } from "@/lib/meetings/types";
import { DailyApi, DailyError, dailyConfig, dailyRequest } from "./api";
import { dailyRpc, parseReservation } from "./rooms";
import { dailyMemberMeetingSelected } from "./selection";
import { dailyParticipantId } from "./tokens";

class RemovalError extends Error {
  constructor(readonly status: number, message = "Participant removal is unavailable.") { super(message); }
}
type Meeting = MeetingAccessRow & {
  status: MeetingStatus; ended_at: string | null; starts_at: string | null;
  ends_at: string | null; created_at: string; last_activity_at: string | null;
};
const bodySchema = z.object({ sessionId: z.uuid() }).strict();
const presenceSchema = z.object({ data: z.array(z.object({ id: z.uuid(), userId: z.string() })) });
const reply = (body: unknown, status: number) => Response.json(body, { status, headers: {
  "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
} });

async function removalInput(request: Request) {
  let origin = new URL(request.url).origin;
  const configured = process.env.DAILY_CONFERENCE_PUBLIC_ORIGIN?.trim();
  if (configured) {
    const canonical = new URL(configured);
    if (canonical.protocol !== "https:" || canonical.origin !== configured || canonical.username || canonical.password) throw new DailyError("configuration");
    origin = canonical.origin;
  }
  if (request.headers.has("origin") && request.headers.get("origin") !== origin) throw new RemovalError(403);
  if (!request.body) throw new RemovalError(400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 1024) { await reader.cancel(); throw new RemovalError(413); }
    chunks.push(chunk.value);
  }
  try { return bodySchema.parse(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
  catch { throw new RemovalError(400); }
}

/** Remove one currently present session, never grant moderator privileges to the SDK. */
export async function removeDailyParticipant(request: Request, meetingId: string) {
  try {
    if (!z.uuid().safeParse(meetingId).success) throw new RemovalError(400);
    const { sessionId } = await removalInput(request);
    const access = await getAccessState();
    if (access.kind !== "allowed") throw new RemovalError(access.kind === "signed-out" ? 401 : 403);
    const db = await createClient();
    const authorize = async () => {
      const [member, found] = await Promise.all([
        db.from("org_members").select("role").eq("org_id", access.membership.orgId)
          .eq("user_id", access.viewer.userId).eq("status", "active").is("removed_at", null).maybeSingle(),
        db.from("meetings").select("id,org_id,meeting_type,team_id,host_id,status,ended_at,starts_at,ends_at,created_at,last_activity_at")
          .eq("id", meetingId).maybeSingle(),
      ]);
      const role = z.enum(["primary_admin", "administrator", "team_leader", "team_member"]).safeParse(member.data?.role);
      if (member.error || !role.success) throw new RemovalError(403);
      const meeting = found.data as Meeting | null;
      if (found.error || !meeting || meeting.org_id !== access.membership.orgId) throw new RemovalError(404);
      // A callee can end a direct call under existing rules, but only its host
      // may remove another participant. Client moderators retain existing scope.
      if (meeting.host_id !== access.viewer.userId && meeting.meeting_type !== "client") throw new RemovalError(403);
      if (!await canManageMeeting(db, meeting, access.viewer, { ...access.membership, role: role.data })) throw new RemovalError(403);
      const status = getMeetingDisplayStatus({ status: meeting.status, endedAt: meeting.ended_at,
        startsAt: meeting.starts_at, endsAt: meeting.ends_at, createdAt: meeting.created_at, lastActivityAt: meeting.last_activity_at });
      if (status !== "active" && status !== "in_progress") throw new RemovalError(410);
      if (!await dailyMemberMeetingSelected(db, meeting.org_id, meeting.id, meeting)) throw new RemovalError(404);
      return meeting;
    };
    const meeting = await authorize();
    const admin = createAdminClient();
    const savedRoom = async () => {
      const data = await dailyRpc(admin, "read_daily_conference_room", { p_org_id: meeting.org_id, p_meeting_id: meeting.id });
      if (data.outcome !== "found") throw new RemovalError(409);
      const room = parseReservation(data, meeting.org_id, meeting.id);
      if (room.status !== "ready" || room.domain !== dailyConfig().domain || Date.parse(room.expires_at) <= Date.now()) throw new RemovalError(409);
      return room;
    };
    const room = await savedRoom();
    if (!await new DailyApi().get(room)) throw new RemovalError(409);
    // Room names come only from the authorized persisted assignment. Check the
    // session against that room; browser-supplied user IDs/room names are refused.
    const presence = await dailyRequest(`/rooms/${room.room_name}/presence?limit=100`);
    if (!presence.ok) throw new DailyError("provider_unavailable");
    const decoded = presenceSchema.safeParse(await presence.json());
    if (!decoded.success) throw new DailyError("provider_invalid_response");
    const target = decoded.data.data.find(p => p.id === sessionId);
    if (!target) throw new RemovalError(404, "That participant is no longer in this meeting.");
    const self = dailyParticipantId(meeting.id, { kind: "member", identity: access.viewer.userId, displayName: "" });
    if (target.userId === self) throw new RemovalError(400, "Use Leave meeting to leave your own session.");
    await authorize();
    const current = await savedRoom();
    if (current.generation !== room.generation || current.room_name !== room.room_name || current.provider_room_id !== room.provider_room_id) throw new RemovalError(409);
    const removed = await dailyRequest(`/rooms/${room.room_name}/eject`, {
      method: "POST", body: JSON.stringify({ ids: [sessionId], ban: false }),
    });
    if (!removed.ok) throw new DailyError("provider_unavailable");
    const confirmation = z.object({ ejectedIds: z.array(z.string()) }).safeParse(await removed.json());
    if (!confirmation.success) throw new DailyError("provider_invalid_response");
    if (!confirmation.data.ejectedIds.includes(sessionId)) throw new RemovalError(409, "That participant has already left this meeting.");
    const audit = await db.rpc("log_audit", { p_org_id: meeting.org_id, p_action: "meeting.participant_removed",
      p_target_type: "meeting", p_target_id: meeting.id, p_metadata: { participantSessionId: sessionId, generation: room.generation } });
    // Provider ejection cannot be rolled back if an independent audit write fails.
    if (audit.error) console.warn("Meeting participant removal audit could not be recorded.");
    return reply({ ok: true }, 200);
  } catch (error) {
    if (error instanceof RemovalError) return reply({ ok: false, error: error.message }, error.status);
    return reply({ ok: false, error: "Could not remove the participant. Please try again." }, 503);
  }
}
