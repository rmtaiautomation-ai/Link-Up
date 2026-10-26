import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { DailyError } from "./api";
import { dailyBackendSelected } from "./rooms";
import { dailyTokensEnabled } from "./tokens";

type SelectionDb = Pick<SupabaseClient, "from">;
type KnownMeeting = { id: string; org_id: string; meeting_type: string; host_id: string | null };

/** Normal internal rollout uses the existing organization and token settings. */
export function dailyInternalMeetingsEnabled(orgId: string) {
  return process.env.DAILY_BACKEND_ORG_ID?.trim() === orgId && dailyTokensEnabled();
}

/** A persisted assignment survives end/reschedule and never falls back to Jitsi.
 * Older appointments without an assignment retain their current provider.
 * Call only after authorizing the member or current guest booking.
 */
export async function dailyClientMeetingSelected(db: SelectionDb, orgId: string, meetingId: string) {
  if (dailyBackendSelected(orgId, meetingId)) return true;
  const normal = dailyInternalMeetingsEnabled(orgId);
  const poc = process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId && Boolean(process.env.DAILY_BOOKING_POC_UID?.trim());
  if (!normal && !poc) return false;
  const saved = await db.from("daily_meeting_rooms").select("meeting_id,org_id")
    .eq("meeting_id", meetingId).eq("org_id", orgId).limit(1).maybeSingle();
  if (saved.error) throw new DailyError("database");
  return saved.data?.meeting_id === meetingId && saved.data?.org_id === orgId;
}

/** Temporary two-account QA scope. Empty means no dynamic call selection. */
export function dailyQaCallPair(orgId: string) {
  if (process.env.DAILY_BACKEND_ORG_ID?.trim() !== orgId) return null;
  const raw = process.env.DAILY_QA_CALL_USER_IDS?.trim();
  if (!raw) return null;
  const pair = raw.split(",").map(value => value.trim());
  if (pair.length !== 2 || pair[0] === pair[1] || pair.some(id => !z.uuid().safeParse(id).success)) throw new DailyError("configuration");
  return pair;
}

/** Provider choice only; existing membership/meeting authorization is mandatory. */
export async function dailyMemberMeetingSelected(db: SelectionDb, orgId: string, meetingId: string, known?: KnownMeeting) {
  if (dailyBackendSelected(orgId, meetingId)) return true;
  const internal = dailyInternalMeetingsEnabled(orgId);
  const pair = internal ? null : dailyQaCallPair(orgId);
  const poc = process.env.DAILY_BOOKING_POC_ORG_ID?.trim() === orgId && Boolean(process.env.DAILY_BOOKING_POC_UID?.trim());
  if (!internal && !pair && !poc) return false;
  // Only pass a meeting just read and authorized on the server. This is provider
  // selection, not an authorization shortcut or browser-supplied data.
  const meeting = known ? { data: known, error: null } : await db.from("meetings").select("id,org_id,meeting_type,host_id")
    .eq("id", meetingId).eq("org_id", orgId).maybeSingle();
  if (meeting.error) throw new DailyError("database");
  if (!meeting.data || meeting.data.org_id !== orgId || meeting.data.id !== meetingId) return false;
  if (meeting.data.meeting_type === "client") return dailyClientMeetingSelected(db, orgId, meetingId);
  if (internal) return ["call", "instant", "team_meeting"].includes(meeting.data.meeting_type);
  if (!pair || meeting.data.meeting_type !== "call") return false;
  const signal = await db.from("call_signals").select("meeting_id,caller_id,callee_id")
    .eq("meeting_id", meetingId).maybeSingle();
  if (signal.error) throw new DailyError("database");
  const row = signal.data;
  return Boolean(row && row.meeting_id === meetingId && row.caller_id === meeting.data.host_id &&
    row.caller_id !== row.callee_id && pair!.includes(row.caller_id) && pair!.includes(row.callee_id));
}

/** Retry only already-reserved call resources, never arbitrary call history. */
export async function dailyQaCallWorkIds(db: SelectionDb, orgId: string) {
  const pair = dailyQaCallPair(orgId);
  if (!pair) return [];
  const result = await db.from("daily_meeting_rooms")
    .select("meeting_id,meetings!inner(org_id,meeting_type,call_signals!inner(caller_id,callee_id))")
    .eq("org_id", orgId).neq("status", "retired")
    .eq("meetings.org_id", orgId).eq("meetings.meeting_type", "call")
    .in("meetings.call_signals.caller_id", pair).in("meetings.call_signals.callee_id", pair).limit(21);
  if (result.error) throw new DailyError("database");
  const ids = [...new Set(z.array(z.object({ meeting_id: z.uuid() })).parse(result.data).map(row => row.meeting_id))];
  if (ids.length > 20) throw new DailyError("configuration");
  // Recheck each trusted identity, rather than treating a join filter as authority.
  const checked = await Promise.all(ids.map(async id => await dailyMemberMeetingSelected(db, orgId, id) ? id : null));
  return checked.filter((id): id is string => id !== null);
}
