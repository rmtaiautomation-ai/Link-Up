import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { DailyApi, DailyError, dailyConfig, dailyRequest } from "./api";
import { dailyRpc, ensureDailyRoom, parseReservation, prepareDailyAudioRoom, waitForDailyRoom, type DailyDb, type DailyReservation } from "./rooms";
import { DAILY_SEND_PERMISSIONS } from "./media-policy";

export const DAILY_TOKEN_LIFETIME_SECONDS = 120;
export type DailyActor = { kind: "member" | "guest"; identity: string; displayName: string };

export function dailyTokensEnabled() {
  const value = process.env.DAILY_CONFERENCE_TOKENS_ENABLED?.trim();
  if (value && value !== "true" && value !== "false") throw new DailyError("configuration");
  return value === "true";
}

export function dailyParticipantId(meetingId: string, actor: DailyActor) {
  const hex = createHash("sha256").update(`${meetingId}:${actor.kind}:${actor.identity}`).digest("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
}

function tokenProperties(room: DailyReservation, actor: DailyActor, now: number) {
  const exp = Math.min(now + DAILY_TOKEN_LIFETIME_SECONDS, Math.floor(Date.parse(room.expires_at) / 1000));
  if (exp <= now + 10) throw new DailyError("unavailable");
  return { room_name: room.room_name, user_id: dailyParticipantId(room.meeting_id, actor),
    user_name: actor.displayName.replace(/[\u0000-\u001f\u007f]/g, "").slice(0,96) || "Participant",
    nbf: now - 5, exp, eject_at_token_exp: false, is_owner: false,
    start_video_off: true, start_audio_off: false, enable_prejoin_ui: false,
    enable_screenshare: true, enable_recording: false, enable_recording_ui: false,
    start_cloud_recording: false, auto_start_transcription: false,
    permissions: { canSend: [...DAILY_SEND_PERMISSIONS], canAdmin: false } };
}

// Daily returns signed JWTs with compressed property names. Decode only the
// authenticated provider response to reject a scope/policy mismatch; this is
// not a general-purpose verifier and never accepts browser-supplied tokens.
const claimsSchema = z.object({ r: z.string(), ud: z.string(), nbf: z.number(), exp: z.number(),
  ejt: z.literal(false), o: z.literal(false), vo: z.literal(true), ao: z.literal(false),
  epui: z.literal(false), ss: z.literal(true), er: z.literal(""), erui: z.literal(false),
  sr: z.literal(false), ast: z.literal(false), p: z.object({ cs: z.literal("a,sv"), ca: z.literal(false) }) });

async function mintDailyToken(room: DailyReservation, actor: DailyActor) {
  const properties = tokenProperties(room, actor, Math.floor(Date.now() / 1000));
  const response = await dailyRequest("/meeting-tokens", { method: "POST", body: JSON.stringify({ properties }) });
  if (!response.ok) throw new DailyError(response.status === 401 || response.status === 403 ? "provider_auth" :
    response.status === 429 ? "provider_rate_limit" : "provider_unavailable");
  try {
    const { token } = z.object({ token: z.string().min(30).max(16000).regex(/^[\w-]+\.[\w-]+\.[\w-]+$/) }).parse(await response.json());
    const claims = claimsSchema.parse(JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8")));
    if (claims.r !== properties.room_name || claims.ud !== properties.user_id || claims.nbf !== properties.nbf || claims.exp !== properties.exp) throw new Error();
    return { token, expiresAt: new Date(properties.exp * 1000).toISOString() };
  } catch { throw new DailyError("provider_invalid_response"); }
}

/** Trusted callers supply a fresh authorization callback, run before and after HTTP. */
export async function issueDailyJoin(db: DailyDb, orgId: string, meetingId: string, actor: DailyActor, authorize: () => Promise<unknown>) {
  await authorize();
  const { room, verified } = await waitForDailyRoom(async () => {
    const current = await dailyRpc(db, "read_daily_conference_room", { p_org_id: orgId, p_meeting_id: meetingId });
    if (current.outcome === "absent") return { room: await ensureDailyRoom(db, orgId, meetingId), verified: false };
    if (current.outcome !== "found") throw new DailyError("unavailable");
    const saved = parseReservation(current, orgId, meetingId);
    if (saved.domain !== dailyConfig().domain) throw new DailyError("configuration");
    if (saved.status === "provisioning" || saved.status === "pending") {
      // An expired interrupted lease can be reclaimed using the existing SQL;
      // a live lease returns busy and is given a short bounded wait.
      return { room: await ensureDailyRoom(db, orgId, meetingId), verified: false };
    }
    if (saved.status !== "ready" || Date.parse(saved.expires_at) <= Date.now() + 5 * 60_000) {
      return { room: await prepareDailyAudioRoom(db, orgId, meetingId), verified: true };
    }
    return { room: saved, verified: false };
  });
  const subjectHash = createHash("sha256").update(`${actor.kind}:${actor.identity}`).digest("hex");
  const args = { p_org_id: orgId, p_meeting_id: meetingId, p_generation: room.generation, p_subject_hash: subjectHash };
  const claim = await waitForDailyRoom(async () => {
    const result = await dailyRpc(db, "claim_daily_conference_token", args);
    if (result.outcome !== "claimed") throw new DailyError(result.outcome === "backoff" || result.outcome === "busy" ? result.outcome : "unavailable");
    return result;
  });
  if (!z.uuid().safeParse(claim.lease_id).success) throw new DailyError("database");
  const lease = { ...args, p_lease_id: claim.lease_id };
  try {
    // Renewal already verified the exact provider identity and policy.
    // Current ready rooms are checked, not rewritten, alongside token minting.
    // Exact legacy audio-only rooms upgrade under the existing room lease. Neither
    // response can escape before both checks and final access/lifecycle CAS pass.
    const [credential] = await Promise.all([
      mintDailyToken(room, actor),
      verified ? Promise.resolve() : new DailyApi().get(room, { allowLegacyAudioOnly: true }).then(async actual => {
        if (!actual) throw new DailyError("provider_unavailable");
        if (!actual.config.enable_screenshare) {
          await waitForDailyRoom(() => prepareDailyAudioRoom(db, orgId, meetingId));
        }
      }),
    ]);
    await authorize();
    if (await dailyRpc(db, "finish_daily_conference_token", { ...lease, p_expires_at: credential.expiresAt }) !== true) throw new DailyError("conflict");
    return { provider: "daily" as const, joinReady: true as const, roomUrl: room.room_url!,
      token: credential.token, expiresAt: credential.expiresAt };
  } catch (error) {
    try { await dailyRpc(db, "release_daily_conference_token", lease); } catch { /* Rate gate persists on failure. */ }
    throw error;
  }
}
