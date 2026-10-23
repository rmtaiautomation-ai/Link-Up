import "server-only";
import { z } from "zod";
import { DailyApi, DailyError, dailyConfig } from "./api";

export type DailyDb = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: unknown }>;
};

const reservationSchema = z.object({
  meeting_id: z.uuid(), org_id: z.uuid(), generation: z.number().int().min(1).max(10),
  room_name: z.string(), domain: z.string(), provider_room_id: z.uuid().nullable(),
  room_url: z.string().nullable(), expires_at: z.string(), lease_id: z.uuid().nullable(),
  status: z.enum(["pending", "provisioning", "ready", "failed", "retiring", "retired"]),
});
export type DailyReservation = z.infer<typeof reservationSchema>;

export async function dailyRpc(db: DailyDb, name: string, args: Record<string, unknown>) {
  try {
    const result = await db.rpc(name, args);
    if (result.error || result.data == null) throw new DailyError("database");
    return result.data;
  } catch (error) { throw error instanceof DailyError ? error : new DailyError("database"); }
}
const rpc = dailyRpc;

export function parseReservation(data: unknown, orgId: string, meetingId: string): DailyReservation {
  const parsed = reservationSchema.safeParse(data);
  if (!parsed.success || parsed.data.org_id !== orgId || parsed.data.meeting_id !== meetingId) throw new DailyError("database");
  return parsed.data;
}

/** Share durable room preparation across instances without retrying rate limits.
 * Each provider call is separately bounded; this wait covers only a busy lease.
 */
export async function waitForDailyRoom<T>(work: () => Promise<T>): Promise<T> {
  const until = Date.now() + 4_000;
  let delay = 150;
  for (;;) {
    try { return await work(); }
    catch (error) {
      if (!(error instanceof DailyError) || error.code !== "busy" || Date.now() >= until) throw error;
      await new Promise(resolve => setTimeout(resolve, Math.min(delay, until - Date.now())));
      delay = Math.min(delay * 2, 1_000);
    }
  }
}

/** Reassert policy and renew an eligible live room's provider join window. */
export async function prepareDailyAudioRoom(db: DailyDb, orgId: string, meetingId: string) {
  const args = { p_org_id: orgId, p_meeting_id: meetingId, p_domain: dailyConfig().domain };
  let data = await rpc(db, "claim_daily_audio_room", args);
  if (data.outcome === "absent") {
    await ensureDailyRoom(db, orgId, meetingId);
    data = await rpc(db, "claim_daily_audio_room", args);
  }
  if (data.outcome !== "claimed") throw new DailyError(data.outcome === "backoff" || data.outcome === "busy" ? data.outcome : "unavailable");
  const room = parseReservation(data, orgId, meetingId);
  try {
    await assertLease(db, room);
    const actual = await new DailyApi().update(room);
    if (await rpc(db, "finish_daily_meeting_room", { ...leaseArgs(room), p_provider_room_id: actual.id, p_room_url: actual.url }) !== true) throw new DailyError("conflict");
    return { ...room, provider_room_id: actual.id, room_url: actual.url, status: "ready" as const, lease_id: null };
  } catch (error) {
    const code = error instanceof DailyError ? error.code : "provider_unavailable";
    try { await rpc(db, "fail_daily_meeting_room", { ...leaseArgs(room), p_error_code: code }); } catch { /* Durable lease remains recoverable. */ }
    throw new DailyError(code);
  }
}

function leaseArgs(room: DailyReservation) {
  return { p_org_id: room.org_id, p_meeting_id: room.meeting_id, p_generation: room.generation, p_lease_id: room.lease_id };
}

async function assertLease(db: DailyDb, room: DailyReservation) {
  if (await rpc(db, "daily_meeting_room_lease_valid", leaseArgs(room)) !== true) throw new DailyError("conflict");
}

/** Test rollout only. The current calling UI is not switched by saving credentials. */
export function dailyBackendSelected(orgId: string, meetingId: string) {
  if (process.env.DAILY_BACKEND_ORG_ID?.trim() !== orgId) return false;
  const ids = (process.env.DAILY_BACKEND_MEETING_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean);
  if (ids.length > 20 || ids.some(id => !z.uuid().safeParse(id).success)) throw new DailyError("configuration");
  return ids.includes(meetingId);
}

/** Trusted backend core; callers must authorize the meeting before entering here. */
export async function ensureDailyRoom(db: DailyDb, orgId: string, meetingId: string,
  options: { refresh?: boolean; newGeneration?: boolean } = {}) {
  const config = dailyConfig();
  const data = await rpc(db, "claim_daily_meeting_room", {
    p_org_id: orgId, p_meeting_id: meetingId, p_domain: config.domain,
    p_refresh: options.refresh ?? false, p_new_generation: options.newGeneration ?? false,
  });
  if (data.outcome === "unavailable" || data.outcome === "retired" || data.outcome === "retiring") throw new DailyError("unavailable");
  if (data.outcome === "changed") throw new DailyError("conflict");
  if (data.outcome === "busy" || data.outcome === "backoff") throw new DailyError(data.outcome);
  if (data.outcome !== "ready" && data.outcome !== "claimed") throw new DailyError("database");
  const room = parseReservation(data, orgId, meetingId);
  if (room.domain !== config.domain) throw new DailyError("configuration");
  if (data.outcome === "ready") return room;
  try {
    const api = new DailyApi();
    await assertLease(db, room);
    let actual = await api.get(room);
    if (!actual) {
      if (room.provider_room_id) throw new DailyError("conflict"); // Never recreate a previously issued room name.
      await assertLease(db, room);
      try { actual = await api.create(room); }
      catch (error) {
        // Recover a committed POST with a lost response or duplicate-name result.
        actual = await api.get(room);
        if (!actual) throw error;
      }
    }
    if (await rpc(db, "finish_daily_meeting_room", { ...leaseArgs(room), p_provider_room_id: actual.id, p_room_url: actual.url }) !== true) {
      throw new DailyError("conflict");
    }
    return { ...room, provider_room_id: actual.id, room_url: actual.url, status: "ready" as const, lease_id: null };
  } catch (error) {
    const code = error instanceof DailyError ? error.code : "provider_unavailable";
    try { await rpc(db, "fail_daily_meeting_room", { ...leaseArgs(room), p_error_code: code }); } catch { /* Reservation remains durable. */ }
    throw new DailyError(code);
  }
}

/** Safe fixed-policy update; accepts no arbitrary client provider settings. */
export async function refreshDailyRoom(db: DailyDb, orgId: string, meetingId: string) {
  const config = dailyConfig();
  const data = await rpc(db, "claim_daily_meeting_room", {
    p_org_id: orgId, p_meeting_id: meetingId, p_domain: config.domain, p_refresh: true, p_new_generation: false,
  });
  if (data.outcome !== "claimed") throw new DailyError(data.outcome === "busy" || data.outcome === "backoff" ? data.outcome : "conflict");
  const room = parseReservation(data, orgId, meetingId);
  try {
    await assertLease(db, room);
    const actual = await new DailyApi().update(room);
    if (await rpc(db, "finish_daily_meeting_room", { ...leaseArgs(room), p_provider_room_id: actual.id, p_room_url: actual.url }) !== true) throw new DailyError("conflict");
    return { ...room, provider_room_id: actual.id, room_url: actual.url, status: "ready" as const, lease_id: null };
  } catch (error) {
    const code = error instanceof DailyError ? error.code : "provider_unavailable";
    try { await rpc(db, "fail_daily_meeting_room", { ...leaseArgs(room), p_error_code: code }); } catch { /* Retry remains durable. */ }
    throw new DailyError(code);
  }
}

/** Trusted lifecycle hook; public DELETE/room-reset endpoints are deliberately absent. */
export async function retireDailyRoom(db: DailyDb, orgId: string, meetingId: string, options: { onlyUnavailable?: boolean } = {}) {
  const data = await rpc(db, options.onlyUnavailable ? "retire_unavailable_daily_meeting_room" : "begin_daily_meeting_room_retirement", { p_org_id: orgId, p_meeting_id: meetingId });
  if (data.outcome === "available") return false;
  if (data.outcome === "absent" || data.outcome === "retired") return;
  if (data.outcome === "busy") throw new DailyError("busy");
  if (data.outcome !== "delete") throw new DailyError("database");
  const room = parseReservation(data, orgId, meetingId);
  try {
    await new DailyApi().delete(room);
    if (await rpc(db, "finish_daily_meeting_room_retirement", { ...leaseArgs(room), p_deleted: true }) !== true) throw new DailyError("conflict");
  } catch (error) {
    try { await rpc(db, "finish_daily_meeting_room_retirement", { ...leaseArgs(room), p_deleted: false }); } catch { /* Remains retiring, never reported deleted. */ }
    throw error instanceof DailyError ? error : new DailyError("provider_unavailable");
  }
}

/** Reconcile the authoritative current meeting, never a stale webhook payload. */
export async function reconcileDailyRoom(db: DailyDb, orgId: string, meetingId: string, bookingSelector: string | null = null) {
  const state = z.discriminatedUnion("outcome", [z.object({ outcome: z.literal("unselected") }),
    z.object({ outcome: z.literal("selected"), available: z.boolean(),
      roomStatus: reservationSchema.shape.status.nullable(), sourceMatches: z.boolean().nullable() }),
  ]).parse(await rpc(db, "read_daily_lifecycle_state", { p_org_id: orgId, p_meeting_id: meetingId, p_booking_selector: bookingSelector }));
  if (state.outcome === "unselected") return null;
  if (!state.available) {
    if (await retireDailyRoom(db, orgId, meetingId, { onlyUnavailable: true }) === false) throw new DailyError("conflict");
    return { status: "retired" as const };
  }
  if (state.roomStatus === "retired" && state.sourceMatches) throw new DailyError("unavailable");
  const replace = state.roomStatus === "retiring" || (state.roomStatus != null && !state.sourceMatches);
  if (replace && state.roomStatus !== "retired") {
    if (await retireDailyRoom(db, orgId, meetingId, { onlyUnavailable: true }) === false) throw new DailyError("conflict");
    if (state.sourceMatches) return { status: "retired" as const };
  }
  const room = await ensureDailyRoom(db, orgId, meetingId, { newGeneration: replace });
  return { status: "ready" as const, roomName: room.room_name };
}
