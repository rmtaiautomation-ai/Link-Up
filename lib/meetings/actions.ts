"use server";

/**
 * Meeting & calling server actions — Module 6.
 *
 * All actions follow the same pattern as other modules:
 *   1. Validate input with Zod.
 *   2. Check access via getAccessState().
 *   3. Talk to Supabase — never trust client-supplied IDs without a DB check.
 *   4. Return ActionResult<T> — never throw.
 *
 * RoomInfo is returned on success so the client can immediately navigate to
 * the correct Jitsi room URL without a second round-trip.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAccessState } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { describeActionError, type ActionResult } from "@/lib/members/errors";
import type { RoomInfo } from "@/lib/meetings/types";
import { canAccessMeeting, canManageMeeting } from "@/lib/meetings/access";
import { guestBookingStatus } from "@/lib/meetings/guest-state";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import { closeSelectedDailyMeeting } from "@/lib/daily/lifecycle";
import { scheduleDailyRoomCleanup, scheduleDailyRoomPreparation } from "@/lib/daily/prewarm";
import { scheduleCallStartedHistory } from "./call-history";
import { scheduleCallPush, deliverRingingCallPushPulse } from "@/lib/push/delivery";
import { scheduleNativeCallEnd } from "@/lib/push/fcm";

/**
 * Sends a periodic Web Push ring pulse while a call or team meeting still has
 * active ringing signals so locked/closed phones keep ringing until answered or ended.
 */
export async function sendRingingPushPulse(meetingId: string): Promise<ActionResult> {
  if (!Uuid.safeParse(meetingId).success) return { ok: false, error: "Invalid meeting ID." };
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };
  try {
    await deliverRingingCallPushPulse(meetingId, access.viewer.userId);
  } catch {
    /* best-effort background push pulse */
  }
  return { ok: true };
}

/** Renew only from a joined conference, using authenticated, server-timed SQL. */
export async function recordMeetingActivity(meetingId: string): Promise<ActionResult> {
  if (!Uuid.safeParse(meetingId).success) return { ok: false, error: "Invalid meeting ID." };
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };
  const client = await createClient();
  const { data, error } = await client.rpc("record_meeting_activity", { p_meeting_id: meetingId });
  return !error && data === true ? { ok: true } : { ok: false, error: "Could not verify conference activity. Please check your connection." };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

import { JITSI_DOMAIN, getJitsiRoomName } from "./jitsi-config";

const Uuid = z.string().uuid();

/** Generates a cryptographically random, URL-safe room identifier. */
function generateRoomId(): string {
  // Produces something like "rh-4f9a1b2c3d4e5f6a7b8c9d0e1f2a3b4c"
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `rh-${hex}`;
}

function buildRoomInfo(
  meetingId: string,
  roomId: string,
  displayName: string,
): RoomInfo {
  return {
    meetingId,
    roomId,
    jitsiUrl: `https://${JITSI_DOMAIN}/${getJitsiRoomName(roomId)}`,
    displayName,
  };
}

// ---------------------------------------------------------------------------
// Busy Status Checks
// ---------------------------------------------------------------------------

/**
 * Computes all user IDs in the organization who are currently busy in an active
 * meeting or ringing/in-progress call.
 */
export async function getOrgBusyUserIds(orgId: string): Promise<string[]> {
  try {
    const admin = createAdminClient();
    const cutoff = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data: meetings, error: mErr } = await admin
      .from("meetings")
      .select("id, status, created_at, ends_at, starts_at, last_activity_at")
      .eq("org_id", orgId)
      .in("status", ["active", "ringing", "in_progress"])
      .is("ended_at", null)
      .gte("created_at", cutoff);

    if (mErr || !meetings || meetings.length === 0) return [];

    const now = Date.now();
    const liveMeetingIds: string[] = [];

    for (const m of meetings) {
      if (m.status === "ringing") {
        if (now - new Date(m.created_at).getTime() < 75_000) {
          liveMeetingIds.push(m.id);
        }
      } else {
        const displayStatus = getMeetingDisplayStatus({
          status: m.status as any,
          startsAt: m.starts_at,
          endsAt: m.ends_at,
          createdAt: m.created_at,
          endedAt: null,
          lastActivityAt: m.last_activity_at,
        });
        if (displayStatus !== "past") {
          liveMeetingIds.push(m.id);
        }
      }
    }

    if (liveMeetingIds.length === 0) return [];

    const busySet = new Set<string>();

    const [{ data: signals }, { data: participants }] = await Promise.all([
      admin
        .from("call_signals")
        .select("caller_id, callee_id, status, created_at")
        .in("meeting_id", liveMeetingIds)
        .in("status", ["ringing", "answered"]),
      admin
        .from("meeting_participants")
        .select("user_id")
        .in("meeting_id", liveMeetingIds),
    ]);

    for (const s of signals ?? []) {
      if (s.status === "ringing") {
        if (now - new Date(s.created_at).getTime() < 75_000) {
          busySet.add(s.caller_id);
          busySet.add(s.callee_id);
        }
      } else {
        busySet.add(s.caller_id);
        busySet.add(s.callee_id);
      }
    }

    for (const p of participants ?? []) {
      busySet.add(p.user_id);
    }

    return Array.from(busySet);
  } catch (err) {
    console.error("Failed to compute busy users:", err);
    return [];
  }
}

/**
 * Server action: Returns all user IDs currently on a call or in a live meeting.
 */
export async function getBusyUsers(): Promise<ActionResult & { data?: string[] }> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };
  const busyUserIds = await getOrgBusyUserIds(access.membership.orgId);
  return { ok: true, data: busyUserIds };
}

// ---------------------------------------------------------------------------
// createCall — person-to-person call
// ---------------------------------------------------------------------------

/**
 * Initiates a person-to-person audio call.
 *
 * Steps:
 *   1. Create a meetings row (type = 'call', status = 'ringing').
 *   2. Add the caller as a participant.
 *   3. Create a call_signals row (status = 'ringing').
 *   4. Return RoomInfo so the caller can navigate to the meeting room.
 */
export async function createCall(
  calleeUserId: string,
): Promise<ActionResult & { data?: RoomInfo }> {
  const parsedCallee = Uuid.safeParse(calleeUserId);
  if (!parsedCallee.success) return { ok: false, error: "Invalid callee ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer, membership } = access;
  const callerId = viewer.userId;
  const calleeId = parsedCallee.data;

  if (callerId === calleeId) {
    return { ok: false, error: "You cannot call yourself." };
  }

  // Prevent calling someone who is already busy on another call
  const busyUsers = await getOrgBusyUserIds(membership.orgId);
  if (busyUsers.includes(calleeId)) {
    return {
      ok: false,
      error: "This person is currently busy on a call. You cannot call them right now.",
    };
  }
  if (busyUsers.includes(callerId)) {
    return {
      ok: false,
      error: "You are already on an active call. Please end your current call first.",
    };
  }

  const supabase = await createClient();
  const roomId = generateRoomId();
  const startedAt = new Date().toISOString();

  // Insert the meeting row
  const { data: meeting, error: meetingError } = await supabase
    .from("meetings")
    .insert({
      org_id: membership.orgId,
      title: `Call`,
      room_id: roomId,
      meeting_type: "call",
      host_id: callerId,
      status: "ringing",
      starts_at: startedAt,
      ends_at: new Date(Date.now() + 2 * 3_600_000).toISOString(), // 2 hours max
    })
    .select("id")
    .single();

  if (meetingError || !meeting) {
    console.error("meetingError:", meetingError);
    return {
      ok: false,
      error: describeActionError(meetingError, "Could not initiate call."),
    };
  }

  const meetingId = meeting.id as string;

  // Add caller as participant
  await supabase
    .from("meeting_participants")
    .insert({ meeting_id: meetingId, user_id: callerId });

  // Create the call signal
  const { error: signalError } = await supabase.from("call_signals").insert({
    meeting_id: meetingId,
    caller_id: callerId,
    callee_id: calleeId,
    status: "ringing",
  });

  if (signalError) {
    console.error("signalError:", signalError);
    // Clean up the meeting if the signal insert fails (unique constraint
    // violation means the callee is already in a ringing call).
    await supabase.from("meetings").delete().eq("id", meetingId);
    return {
      ok: false,
      error:
        signalError.code === "23505"
          ? "That person is already on another call. Try again in a moment."
          : describeActionError(signalError, "Could not initiate call."),
    };
  }

  // Neither room preparation nor best-effort Chat history should delay placement.
  scheduleDailyRoomPreparation(membership.orgId, meetingId, callerId);
  scheduleCallStartedHistory(callerId, calleeId, startedAt);
  scheduleCallPush(meetingId, callerId);

  return {
    ok: true,
    data: buildRoomInfo(meetingId, roomId, viewer.fullName ?? viewer.email),
  };
}

// ---------------------------------------------------------------------------
// createTeamMeeting — meeting for an entire team
// ---------------------------------------------------------------------------

async function ringTeamMembers(
  supabase: Awaited<ReturnType<typeof createClient>>,
  meetingId: string,
  teamId: string,
  callerId: string,
) {
  const { data: members } = await supabase
    .from("team_members")
    .select("user_id")
    .eq("team_id", teamId)
    .is("removed_at", null);

  if (!members || members.length === 0) return;

  const calleeIds = members
    .filter((m) => m.user_id !== callerId)
    .map((m) => m.user_id);

  if (calleeIds.length === 0) return;

  // Clear any leftover ringing signals for these team members so the unique constraint
  // on call_signals(callee_id) where status='ringing' never blocks a fresh group call ring.
  await supabase
    .from("call_signals")
    .update({ status: "cancelled", responded_at: new Date().toISOString() })
    .in("callee_id", calleeIds)
    .eq("status", "ringing");

  const signalsToInsert = calleeIds.map((calleeId) => ({
    meeting_id: meetingId,
    caller_id: callerId,
    callee_id: calleeId,
    status: "ringing",
  }));

  await Promise.all(
    signalsToInsert.map((signal) =>
      supabase.from("call_signals").insert(signal),
    ),
  );
  scheduleCallPush(meetingId, callerId);
}

/**
 * Creates a team meeting and notifies active team members.
 * The host is added as the first participant; others join voluntarily.
 */
export async function createTeamMeeting(
  teamId: string,
): Promise<ActionResult & { data?: RoomInfo }> {
  const parsedTeam = Uuid.safeParse(teamId);
  if (!parsedTeam.success) return { ok: false, error: "Invalid team ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer, membership } = access;
  const supabase = await createClient();

  // Verify the team belongs to the same org
  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("id", parsedTeam.data)
    .eq("org_id", membership.orgId)
    .single();

  if (teamError || !team) {
    return { ok: false, error: "Team not found." };
  }

  const { data: existing } = await supabase.from("meetings")
    .select("id, org_id, room_id, meeting_type, team_id, host_id, status, starts_at, ends_at, created_at, ended_at, last_activity_at")
    .eq("org_id", membership.orgId).eq("team_id", parsedTeam.data)
    .eq("meeting_type", "team_meeting").eq("status", "active")
    .is("ended_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing && getMeetingDisplayStatus({
    status: existing.status, startsAt: existing.starts_at, endsAt: existing.ends_at,
    createdAt: existing.created_at, endedAt: existing.ended_at, lastActivityAt: existing.last_activity_at
  }) !== "past") {
    if (!await canAccessMeeting(supabase, existing, viewer, membership)) {
      return { ok: false, error: "A meeting is already active for this team." };
    }
    await ringTeamMembers(supabase, existing.id, parsedTeam.data, viewer.userId);
    return { ok: true, data: buildRoomInfo(existing.id, existing.room_id, viewer.fullName ?? viewer.email) };
  }

  const roomId = generateRoomId();
  const teamName = (team as { name: string }).name;

  const { data: meeting, error: meetingError } = await supabase
    .from("meetings")
    .insert({
      org_id: membership.orgId,
      title: `${teamName} Meeting`,
      room_id: roomId,
      meeting_type: "team_meeting",
      team_id: parsedTeam.data,
      host_id: viewer.userId,
      status: "active",
      ended_at: null,
      started_at: new Date().toISOString(),
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    })
    .select("id")
    .single();

  if (meetingError || !meeting) {
    return {
      ok: false,
      error: describeActionError(meetingError, "Could not start team meeting."),
    };
  }

  const meetingId = (meeting as { id: string }).id;

  scheduleDailyRoomPreparation(membership.orgId, meetingId, viewer.userId);

  // Add host as first participant
  await supabase
    .from("meeting_participants")
    .insert({ meeting_id: meetingId, user_id: viewer.userId });

  // Ring all other active team members
  await ringTeamMembers(supabase, meetingId, parsedTeam.data, viewer.userId);

  revalidatePath("/meetings");

  const { data: convId } = await supabase.rpc("team_conversation_id", { p_team_id: parsedTeam.data });
  if (convId) {
    await supabase.from("messages").insert({
      conversation_id: convId as string,
      sender_id: viewer.userId,
      body: JSON.stringify({ event: "started" }),
      kind: "call_log",
    });
  }

  return {
    ok: true,
    data: buildRoomInfo(meetingId, roomId, viewer.fullName ?? viewer.email),
  };
}

// ---------------------------------------------------------------------------
// createInstantMeeting — ad-hoc meeting from Dashboard
// ---------------------------------------------------------------------------

/**
 * Creates an instant (ad-hoc) meeting from the Dashboard "Start Meeting" button.
 * Anyone with the link / room ID from the same org can join.
 */
export async function createInstantMeeting(): Promise<
  ActionResult & { data?: RoomInfo }
> {
  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer, membership } = access;
  const supabase = await createClient();
  const { data: existing } = await supabase.from("meetings")
    .select("id, room_id, status, starts_at, ends_at, created_at, ended_at, last_activity_at")
    .eq("org_id", membership.orgId).eq("host_id", viewer.userId).eq("meeting_type", "instant")
    .eq("status", "active").is("ended_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existing && getMeetingDisplayStatus({
    status: existing.status, startsAt: existing.starts_at, endsAt: existing.ends_at,
    createdAt: existing.created_at, endedAt: existing.ended_at, lastActivityAt: existing.last_activity_at
  }) !== "past") {
    return { ok: true, data: buildRoomInfo(existing.id, existing.room_id, viewer.fullName ?? viewer.email) };
  }
  const roomId = generateRoomId();

  const { data: meeting, error: meetingError } = await supabase
    .from("meetings")
    .insert({
      org_id: membership.orgId,
      title: "Instant Meeting",
      room_id: roomId,
      meeting_type: "instant",
      host_id: viewer.userId,
      status: "active",
      started_at: new Date().toISOString(),
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    })
    .select("id")
    .single();

  if (meetingError || !meeting) {
    return {
      ok: false,
      error: describeActionError(meetingError, "Could not start meeting."),
    };
  }

  const meetingId = (meeting as { id: string }).id;

  scheduleDailyRoomPreparation(membership.orgId, meetingId, viewer.userId);

  await supabase
    .from("meeting_participants")
    .insert({ meeting_id: meetingId, user_id: viewer.userId });

  revalidatePath("/meetings");
  revalidatePath("/dashboard");

  return {
    ok: true,
    data: buildRoomInfo(meetingId, roomId, viewer.fullName ?? viewer.email),
  };
}

// ---------------------------------------------------------------------------
// answerCall
// ---------------------------------------------------------------------------

/**
 * Marks a call_signal as 'answered' and returns the RoomInfo so the callee
 * can navigate to the meeting room.
 */
export async function answerCall(
  callSignalId: string,
): Promise<ActionResult & { data?: RoomInfo }> {
  const parsedId = Uuid.safeParse(callSignalId);
  if (!parsedId.success) return { ok: false, error: "Invalid call signal ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer } = access;
  const supabase = await createClient();

  // Fetch the signal — RLS ensures only the caller or callee can see it.
  const { data: signal, error: signalError } = await supabase
    .from("call_signals")
    .select("id, meeting_id, callee_id, status, created_at, meetings!inner(status, ended_at)")
    .eq("id", parsedId.data)
    .single();

  if (signalError || !signal) {
    return { ok: false, error: "Call not found." };
  }

  const sig = signal as unknown as {
    id: string;
    meeting_id: string;
    callee_id: string;
    status: string;
    created_at: string;
    meetings: any;
  };

  const meetingStatus = Array.isArray(sig.meetings) ? sig.meetings[0]?.status : sig.meetings?.status;
  const meetingEndedAt = Array.isArray(sig.meetings) ? sig.meetings[0]?.ended_at : sig.meetings?.ended_at;

  if (sig.callee_id !== viewer.userId) {
    return { ok: false, error: "You are not the intended recipient of this call." };
  }

  if (sig.status !== "ringing") {
    return { ok: false, error: "This call is no longer active." };
  }

  // Prevent answering calls for meetings that have already ended or expired
  if (meetingStatus === "ended" || meetingEndedAt || meetingStatus === "cancelled" || meetingStatus === "declined" || meetingStatus === "missed") {
    await supabase
      .from("call_signals")
      .update({ status: "missed", responded_at: new Date().toISOString() })
      .eq("id", parsedId.data);
    return { ok: false, error: "This meeting has already ended." };
  }

  const ageMs = Date.now() - new Date(sig.created_at).getTime();
  if (ageMs >= 75_000) {
    await supabase
      .from("call_signals")
      .update({ status: "missed", responded_at: new Date().toISOString() })
      .eq("id", parsedId.data);
    return { ok: false, error: "This call has expired." };
  }

  // Mark signal answered
  const { data: answered, error: updateError } = await supabase
    .from("call_signals")
    .update({ status: "answered", responded_at: new Date().toISOString() })
    .eq("id", parsedId.data).eq("status", "ringing")
    .select("id").maybeSingle();

  if (updateError) {
    return {
      ok: false,
      error: describeActionError(updateError, "Could not answer call."),
    };
  }
  if (!answered) return { ok: false, error: "This call is no longer active." };

  scheduleNativeCallEnd(sig.id, sig.callee_id);

  // Update the meeting status to 'active' only if currently ringing
  await supabase
    .from("meetings")
    .update({ status: "active", started_at: new Date().toISOString() })
    .eq("id", sig.meeting_id)
    .eq("status", "ringing");

  // Add the callee as a participant (upsert is idempotent — ignores if already present)
  await supabase
    .from("meeting_participants")
    .upsert(
      { meeting_id: sig.meeting_id, user_id: viewer.userId },
      { onConflict: "meeting_id,user_id", ignoreDuplicates: true },
    );

  // Fetch the room_id
  const { data: meetingRow } = await supabase
    .from("meetings")
    .select("room_id, status, ended_at, starts_at, ends_at, created_at, last_activity_at")
    .eq("id", sig.meeting_id)
    .single();

  if (!meetingRow) {
    return { ok: false, error: "Meeting room not found." };
  }
  if (["ended", "cancelled", "declined", "missed"].includes(meetingRow.status) || meetingRow.ended_at ||
    getMeetingDisplayStatus({
      status: meetingRow.status, startsAt: meetingRow.starts_at, endsAt: meetingRow.ends_at,
      createdAt: meetingRow.created_at, lastActivityAt: meetingRow.last_activity_at
    }) === "past") {
    return { ok: false, error: "This meeting has already ended." };
  }

  const roomId = (meetingRow as { room_id: string }).room_id;

  return {
    ok: true,
    data: buildRoomInfo(sig.meeting_id, roomId, viewer.fullName ?? viewer.email),
  };
}

// ---------------------------------------------------------------------------
// declineCall
// ---------------------------------------------------------------------------

/**
 * Marks a call_signal as 'declined'. The CallingOverlay on the caller side
 * will pick this up via Realtime and show a brief "Call declined" message.
 */
export async function declineCall(
  callSignalId: string,
): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(callSignalId);
  if (!parsedId.success) return { ok: false, error: "Invalid call signal ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer } = access;
  const supabase = await createClient();

  const { data: signal, error: signalError } = await supabase
    .from("call_signals")
    .select("id, callee_id, meeting_id, status, meetings!inner(meeting_type)")
    .eq("id", parsedId.data)
    .single();

  if (signalError || !signal) {
    return { ok: false, error: "Call not found." };
  }

  const sig = signal as unknown as {
    id: string;
    callee_id: string;
    meeting_id: string;
    status: string;
    meetings: any;
  };

  const meetingType = Array.isArray(sig.meetings) ? sig.meetings[0]?.meeting_type : sig.meetings?.meeting_type;

  if (sig.callee_id !== viewer.userId) {
    return { ok: false, error: "You are not the intended recipient of this call." };
  }

  if (sig.status !== "ringing") {
    return { ok: false, error: "This call is no longer active." };
  }

  const { error: updateError } = await supabase
    .from("call_signals")
    .update({ status: "declined", responded_at: new Date().toISOString() })
    .eq("id", parsedId.data);

  if (updateError) {
    return {
      ok: false,
      error: describeActionError(updateError, "Could not decline call."),
    };
  }

  scheduleNativeCallEnd(sig.id, sig.callee_id);

  // Mark the meeting as declined too, unless it's a team meeting
  if (meetingType !== "team_meeting") {
    await supabase
      .from("meetings")
      .update({ status: "declined", ended_at: new Date().toISOString() })
      .eq("id", sig.meeting_id);
    scheduleDailyRoomCleanup(access.membership.orgId, sig.meeting_id);
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// cancelCall — caller cancels before it is answered
// ---------------------------------------------------------------------------

/**
 * Allows the caller to cancel an outgoing call before the callee answers.
 */
export async function cancelCall(
  callSignalId: string,
): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(callSignalId);
  if (!parsedId.success) return { ok: false, error: "Invalid call signal ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer } = access;
  const supabase = await createClient();

  const { data: signal, error: signalError } = await supabase
    .from("call_signals")
    .select("id, caller_id, callee_id, meeting_id, status, meetings!inner(meeting_type)")
    .eq("id", parsedId.data)
    .single();

  if (signalError || !signal) {
    return { ok: false, error: "Call not found." };
  }

  const sig = signal as unknown as {
    id: string;
    caller_id: string;
    callee_id: string;
    meeting_id: string;
    status: string;
    meetings: any;
  };

  const meetingType = Array.isArray(sig.meetings) ? sig.meetings[0]?.meeting_type : sig.meetings?.meeting_type;

  if (sig.caller_id !== viewer.userId) {
    return { ok: false, error: "You did not initiate this call." };
  }

  if (sig.status !== "ringing") {
    return { ok: false, error: "This call is no longer active." };
  }

  await supabase
    .from("call_signals")
    .update({ status: "cancelled", responded_at: new Date().toISOString() })
    .eq("id", parsedId.data);

  scheduleNativeCallEnd(sig.id, sig.callee_id);

  if (meetingType !== "team_meeting") {
    await supabase
      .from("meetings")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", sig.meeting_id);
    scheduleDailyRoomCleanup(access.membership.orgId, sig.meeting_id);

    // Add call_log to chat
    const { data: convId } = await supabase.rpc("open_direct_conversation", {
      p_other_user_id: sig.callee_id,
    });

    if (convId) {
      await supabase.from("messages").insert({
        conversation_id: convId as string,
        sender_id: viewer.userId,
        body: JSON.stringify({ event: "cancelled" }),
        kind: "call_log",
      });
    }
  }

  return { ok: true };
}

// ---------------------------------------------------------------------------
// missCall — automatic timeout when caller gives up or 30s passes
// ---------------------------------------------------------------------------

/**
 * Called when the 30-second ring timeout is reached without an answer.
 */
export async function missCall(
  callSignalId: string,
): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(callSignalId);
  if (!parsedId.success) return { ok: false, error: "Invalid call signal ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer } = access;
  const supabase = await createClient();

  const { data: signal, error: signalError } = await supabase
    .from("call_signals")
    .select("id, caller_id, callee_id, meeting_id, status, meetings!inner(meeting_type)")
    .eq("id", parsedId.data)
    .single();

  if (signalError || !signal) {
    return { ok: false, error: "Call not found." };
  }

  const sig = signal as unknown as {
    id: string;
    caller_id: string;
    callee_id: string;
    meeting_id: string;
    status: string;
    meetings: any;
  };

  const meetingType = Array.isArray(sig.meetings) ? sig.meetings[0]?.meeting_type : sig.meetings?.meeting_type;

  if (sig.caller_id !== viewer.userId && sig.callee_id !== viewer.userId) {
    return { ok: false, error: "You are not a participant in this call." };
  }

  if (sig.status !== "ringing") {
    return { ok: false, error: "This call is no longer active." };
  }

  await supabase
    .from("call_signals")
    .update({ status: "missed", responded_at: new Date().toISOString() })
    .eq("id", parsedId.data);

  scheduleNativeCallEnd(sig.id, sig.callee_id);

  if (meetingType !== "team_meeting") {
    await supabase
      .from("meetings")
      .update({ status: "missed", ended_at: new Date().toISOString() })
      .eq("id", sig.meeting_id)
      .eq("status", "ringing");
    scheduleDailyRoomCleanup(access.membership.orgId, sig.meeting_id);

    // Add call_log to direct chat
    const { data: convId } = await supabase.rpc("open_direct_conversation", {
      p_other_user_id: sig.callee_id,
    });

    if (convId) {
      await supabase.from("messages").insert({
        conversation_id: convId as string,
        sender_id: sig.caller_id,
        body: JSON.stringify({ event: "missed" }),
        kind: "call_log",
      });
    }
  }

  // Fetch caller details for notification title
  let callerName = "Someone";
  if (viewer.userId === sig.caller_id) {
    callerName = viewer.fullName ?? viewer.email ?? "Someone";
  } else {
    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", sig.caller_id)
      .single();
    if (callerProfile?.full_name) {
      callerName = callerProfile.full_name;
    }
  }

  // Send missed_call notification to callee via admin client
  await sendMissedCallNotification({
    orgId: access.membership.orgId,
    calleeId: sig.callee_id,
    callerId: sig.caller_id,
    callerName,
    meetingId: sig.meeting_id,
    signalId: sig.id,
  });

  return { ok: true };
}

/**
 * Sends a missed_call notification using the privileged admin client so it bypasses
 * the table write restriction and deduplicates via event_id.
 */
async function sendMissedCallNotification(params: {
  orgId: string;
  calleeId: string;
  callerId: string;
  callerName?: string;
  meetingId: string;
  signalId: string;
}) {
  try {
    const adminClient = createAdminClient();
    let callerName = params.callerName;
    if (!callerName) {
      const { data: profile } = await adminClient
        .from("profiles")
        .select("full_name")
        .eq("id", params.callerId)
        .single();
      callerName = profile?.full_name ?? "Someone";
    }

    await adminClient.from("notifications").insert({
      org_id: params.orgId,
      user_id: params.calleeId,
      kind: "missed_call",
      title: `Missed call from ${callerName}`,
      body: "You missed a call.",
      actor_id: params.callerId,
      related_type: "meeting",
      related_id: params.meetingId,
      event_id: `missed_call:${params.signalId}`,
    });
  } catch (err) {
    console.error("Failed to send missed call notification:", err);
  }
}

/**
 * Sweeps call signals for a meeting that are still ringing past 40 seconds,
 * marking them missed and issuing notifications for offline/absent members.
 */
export async function sweepStaleSignals(
  meetingId: string,
): Promise<ActionResult & { sweptCount?: number }> {
  const parsedId = Uuid.safeParse(meetingId);
  if (!parsedId.success) return { ok: false, error: "Invalid meeting ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();
  const cutoff = new Date(Date.now() - 70_000).toISOString();

  const { data: staleSignals } = await supabase
    .from("call_signals")
    .select("id, caller_id, callee_id, meeting_id")
    .eq("meeting_id", parsedId.data)
    .eq("status", "ringing")
    .lte("created_at", cutoff);

  if (!staleSignals || staleSignals.length === 0) {
    return { ok: true, sweptCount: 0 };
  }

  const staleIds = staleSignals.map((s) => s.id);
  await supabase
    .from("call_signals")
    .update({ status: "missed", responded_at: new Date().toISOString() })
    .in("id", staleIds);

  for (const sig of staleSignals) {
    await sendMissedCallNotification({
      orgId: access.membership.orgId,
      calleeId: sig.callee_id,
      callerId: sig.caller_id,
      meetingId: sig.meeting_id,
      signalId: sig.id,
    });
  }

  return { ok: true, sweptCount: staleSignals.length };
}

// ---------------------------------------------------------------------------
// endMeeting
// ---------------------------------------------------------------------------

/**
 * Called when the last participant leaves (or the host explicitly ends the meeting).
 * Records the end time and computes duration.
 */
export async function endMeeting(meetingId: string): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(meetingId);
  if (!parsedId.success) return { ok: false, error: "Invalid meeting ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  // Fetch the meeting — RLS ensures caller is in the same org.
  const { data: meeting, error: fetchError } = await supabase
    .from("meetings")
    .select("id, org_id, started_at, ended_at, status, meeting_type, team_id, host_id")
    .eq("id", parsedId.data)
    .single();

  if (fetchError || !meeting) {
    return { ok: false, error: "Meeting not found." };
  }

  const m = meeting as {
    id: string;
    org_id: string;
    started_at: string | null;
    status: string;
    meeting_type: string;
    team_id: string | null;
    host_id: string;
    ended_at: string | null;
  };

  if (!await canManageMeeting(supabase, m, access.viewer, access.membership)) {
    return { ok: false, error: "You do not have permission to end this meeting." };
  }

  // Notification reads must not delay the authoritative End CAS/realtime event.
  const readRemainingSignals = async () => (await supabase
    .from("call_signals")
    .select("id, caller_id, callee_id, meeting_id")
    .eq("meeting_id", parsedId.data)
    .eq("status", "ringing")).data;

  if (m.status === "ended") {
    const providerClosure = closeSelectedDailyMeeting(m.org_id, m.id);
    const remainingSignals = await readRemainingSignals();
    // Idempotent — already ended, but ensure signals are cleaned up
    if (remainingSignals && remainingSignals.length > 0) {
      await supabase
        .from("call_signals")
        .update({
          status: "missed",
          responded_at: new Date().toISOString(),
        })
        .eq("meeting_id", parsedId.data)
        .eq("status", "ringing");

      for (const sig of remainingSignals) {
        await sendMissedCallNotification({
          orgId: access.membership.orgId,
          calleeId: sig.callee_id,
          callerId: sig.caller_id,
          meetingId: sig.meeting_id,
          signalId: sig.id,
        });
      }
    }
    return providerClosure;
  }

  if (["cancelled", "declined", "missed"].includes(m.status) || m.ended_at) {
    return { ok: false, error: "This meeting is no longer active." };
  }
  const endedAt = new Date();
  const startedAt = m.started_at ? new Date(m.started_at) : endedAt;
  const durationSeconds = Math.floor(
    (endedAt.getTime() - startedAt.getTime()) / 1000,
  );

  const { data: endedMeeting, error: updateError } = await supabase
    .from("meetings")
    .update({
      status: "ended",
      ended_at: endedAt.toISOString(),
      duration_seconds: durationSeconds,
    })
    .eq("id", parsedId.data).eq("status", m.status).is("ended_at", null)
    .select("id").maybeSingle();

  if (updateError) {
    return {
      ok: false,
      error: describeActionError(updateError, "Could not end meeting."),
    };
  }

  if (!endedMeeting) {
    const { data: latest } = await supabase.from("meetings").select("status").eq("id", parsedId.data).maybeSingle();
    return latest?.status === "ended" ? closeSelectedDailyMeeting(m.org_id, m.id) : { ok: false, error: "The meeting changed before it could be ended. Refresh and try again." };
  }

  // Audio revocation and notification/chat work are independent after the CAS.
  // closeSelectedDailyMeeting sanitizes failures and retains durable retry state.
  const providerClosure = closeSelectedDailyMeeting(m.org_id, m.id);
  const remainingSignals = await readRemainingSignals();

  // Clean up any remaining ringing call signals for this meeting and notify
  if (remainingSignals && remainingSignals.length > 0) {
    await supabase
      .from("call_signals")
      .update({
        status: "missed",
        responded_at: endedAt.toISOString(),
      })
      .eq("meeting_id", parsedId.data)
      .eq("status", "ringing");

    for (const sig of remainingSignals) {
      await sendMissedCallNotification({
        orgId: access.membership.orgId,
        calleeId: sig.callee_id,
        callerId: sig.caller_id,
        meetingId: sig.meeting_id,
        signalId: sig.id,
      });
    }
  }

  // Record call_log in the chat
  if (m.meeting_type === "call") {
    const { data: signal } = await supabase
      .from("call_signals")
      .select("caller_id, callee_id")
      .eq("meeting_id", parsedId.data)
      .single();

    if (signal) {
      const otherUserId = signal.caller_id === access.viewer.userId ? signal.callee_id : signal.caller_id;
      const { data: convId } = await supabase.rpc("open_direct_conversation", {
        p_other_user_id: otherUserId,
      });

      if (convId) {
        await supabase.from("messages").insert({
          conversation_id: convId as string,
          sender_id: access.viewer.userId,
          body: JSON.stringify({ event: "ended", durationSeconds }),
          kind: "call_log",
        });
      }
    }
  } else if (m.meeting_type === "team_meeting" && m.team_id) {
    const { data: convId } = await supabase.rpc("team_conversation_id", { p_team_id: m.team_id });
    if (convId) {
      await supabase.from("messages").insert({
        conversation_id: convId as string,
        sender_id: access.viewer.userId,
        body: JSON.stringify({ event: "ended", durationSeconds }),
        kind: "call_log",
      });
    }
  }

  revalidatePath("/meetings");
  return providerClosure;
}

// ---------------------------------------------------------------------------
// joinMeeting — authorization check before entering an existing meeting
// ---------------------------------------------------------------------------

/**
 * Validates that the current user is allowed to join the meeting, then
 * returns the RoomInfo needed to load the Jitsi room.
 *
 * Allowed if:
 *   - User is in the same org.
 *   - For 'call' type: user is caller or callee.
 *   - For 'team_meeting': user is an active member of the team.
 *   - For 'instant': any org member may join.
 *   - Meeting is not already 'ended', 'declined', or 'missed'.
 */
export async function joinMeeting(
  meetingId: string,
): Promise<ActionResult & { data?: RoomInfo }> {
  const parsedId = Uuid.safeParse(meetingId);
  if (!parsedId.success) return { ok: false, error: "Invalid meeting ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const { viewer, membership } = access;
  const supabase = await createClient();

  const { data: meeting, error: fetchError } = await supabase
    .from("meetings")
    .select("id, org_id, room_id, meeting_type, team_id, host_id, status, ended_at, starts_at, ends_at, created_at, last_activity_at")
    .eq("id", parsedId.data)
    .single();

  if (fetchError || !meeting) {
    return { ok: false, error: "Meeting not found." };
  }

  const m = meeting as {
    id: string;
    org_id: string;
    room_id: string;
    meeting_type: string;
    team_id: string | null;
    host_id: string;
    status: string;
    ended_at: string | null;
    starts_at: string | null;
    ends_at: string | null;
    created_at: string;
    last_activity_at: string | null;
  };

  // Org isolation
  if (m.org_id !== membership.orgId) {
    return { ok: false, error: "You do not have access to this meeting." };
  }

  // Status check
  const closedStatuses = ["ended", "declined", "missed", "cancelled"];
  if (closedStatuses.includes(m.status) || m.ended_at) {
    return { ok: false, error: "This meeting has already ended." };
  }

  if (!await canAccessMeeting(supabase, m, viewer, membership)) {
    return { ok: false, error: "You do not have access to this meeting." };
  }
  if (getMeetingDisplayStatus({
    status: m.status as import("./types").MeetingStatus, endedAt: m.ended_at,
    startsAt: m.starts_at, endsAt: m.ends_at, createdAt: m.created_at, lastActivityAt: m.last_activity_at
  }) === "past") {
    return { ok: false, error: "This meeting has expired." };
  }
  // 'instant' — any org member may join; org isolation check above already covers it.

  // Add joiner as participant (idempotent via unique constraint)
  await supabase
    .from("meeting_participants")
    .upsert(
      { meeting_id: parsedId.data, user_id: viewer.userId },
      { onConflict: "meeting_id,user_id", ignoreDuplicates: true },
    );

  return {
    ok: true,
    data: buildRoomInfo(
      parsedId.data,
      m.room_id,
      viewer.fullName ?? viewer.email,
    ),
  };
}

// ---------------------------------------------------------------------------
// updateMeetingStatus
// ---------------------------------------------------------------------------

export async function updateMeetingStatus(
  meetingId: string,
  status: "scheduled" | "waiting" | "in_progress" | "cancelled" | "ended",
): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(meetingId);
  if (!parsedId.success) return { ok: false, error: "Invalid meeting ID." };
  if (!z.enum(["scheduled", "waiting", "in_progress", "cancelled", "ended"]).safeParse(status).success) {
    return { ok: false, error: "Invalid meeting status." };
  }

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  const supabase = await createClient();

  // Basic org isolation and permissions check - Admin or Team Leader can update
  const { data: meeting, error: fetchError } = await supabase
    .from("meetings")
    .select("id, org_id, team_id, host_id, meeting_type, status, starts_at, ends_at, started_at, ended_at")
    .eq("id", parsedId.data)
    .single();

  if (fetchError || !meeting) {
    return { ok: false, error: "Meeting not found." };
  }

  if (meeting.org_id !== access.membership.orgId) {
    return { ok: false, error: "You do not have access to this meeting." };
  }

  if (!await canManageMeeting(supabase, meeting, access.viewer, access.membership)) {
    return { ok: false, error: "You do not have permission to update this meeting." };
  }
  if (["ended", "cancelled", "declined", "missed"].includes(meeting.status) || meeting.ended_at) {
    return { ok: false, error: "This meeting has already ended." };
  }
  if (status === "ended") {
    return endMeeting(parsedId.data);
  }

  if (meeting.meeting_type === "client" && status === "in_progress") {
    if (guestBookingStatus(meeting) === "expired") return { ok: false, error: "This appointment has expired." };
    if (meeting.status === "in_progress") return { ok: true };
    if (meeting.status !== "waiting") return { ok: false, error: "The client must enter the waiting room before admission." };
  }

  const updates: { status: string; started_at?: string } = { status };
  if (status === "in_progress") {
    updates.started_at = new Date().toISOString();
  }

  let mutation = supabase.from("meetings").update(updates)
    .eq("id", parsedId.data).eq("status", meeting.status).is("ended_at", null);
  if (meeting.meeting_type === "client" && status === "in_progress") {
    mutation = meeting.ends_at ? mutation.eq("ends_at", meeting.ends_at).gt("ends_at", new Date().toISOString()) : mutation.is("ends_at", null);
    mutation = meeting.starts_at ? mutation.eq("starts_at", meeting.starts_at) : mutation.is("starts_at", null);
    if (!meeting.ends_at) mutation = mutation.gt("starts_at", new Date(Date.now() - 2 * 3_600_000).toISOString());
  }
  const { data: updated, error: updateError } = await mutation.select("id").maybeSingle();

  if (updateError) {
    return { ok: false, error: describeActionError(updateError, "Failed to update meeting status") };
  }
  if (!updated) return { ok: false, error: "The meeting changed or access was denied. Refresh and try again." };

  revalidatePath("/meetings");
  return { ok: true };
}

// ---------------------------------------------------------------------------
// assignMeetingToTeam
// ---------------------------------------------------------------------------

export async function assignMeetingToTeam(
  meetingId: string,
  teamId: string | null,
): Promise<ActionResult> {
  const parsedId = Uuid.safeParse(meetingId);
  if (!parsedId.success) return { ok: false, error: "Invalid meeting ID." };

  const access = await getAccessState();
  if (access.kind !== "allowed") return { ok: false, error: "You are not signed in." };

  if (access.membership.role !== "primary_admin") {
    return { ok: false, error: "Only admins can reassign meetings." };
  }

  const supabase = await createClient();

  // Verify meeting belongs to org
  const { data: meeting, error: fetchError } = await supabase
    .from("meetings")
    .select("org_id")
    .eq("id", parsedId.data)
    .single();

  if (fetchError || !meeting || meeting.org_id !== access.membership.orgId) {
    return { ok: false, error: "Meeting not found." };
  }

  const { error: updateError } = await supabase
    .from("meetings")
    .update({ team_id: teamId })
    .eq("id", parsedId.data);

  if (updateError) {
    return { ok: false, error: describeActionError(updateError, "Failed to reassign meeting") };
  }

  revalidatePath("/meetings");
  return { ok: true };
}
