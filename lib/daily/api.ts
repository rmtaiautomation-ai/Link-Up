import "server-only";
import { z } from "zod";
import { DAILY_SEND_PERMISSIONS, hasDailySendPermissions } from "./media-policy";

export type DailyErrorCode = "configuration" | "database" | "provider_auth" | "provider_rate_limit" |
  "provider_unavailable" | "provider_invalid_response" | "conflict" | "unavailable" | "busy" | "backoff";

export class DailyError extends Error {
  constructor(public readonly code: DailyErrorCode) {
    super("The meeting service could not complete this request. Please try again.");
  }
}

export function dailyConfig() {
  const apiKey = process.env.DAILY_API_KEY?.trim();
  const domain = process.env.DAILY_DOMAIN?.trim();
  if (!apiKey || /\s/.test(apiKey) || !domain || !/^[a-z0-9][a-z0-9-]*\.daily\.co$/.test(domain)) {
    throw new DailyError("configuration");
  }
  return { apiKey, domain };
}

export async function dailyRequest(path: string, init?: RequestInit): Promise<Response> {
  const { apiKey } = dailyConfig();
  try {
    return await fetch(`https://api.daily.co/v1${path}`, {
      ...init, headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
    });
  } catch { throw new DailyError("provider_unavailable"); }
}

const roomSchema = z.object({
  id: z.uuid(), name: z.string(), url: z.string(), privacy: z.literal("private"),
  config: z.object({
    exp: z.number().int(), start_video_off: z.literal(true),
    // Daily omits false-valued defaults from its stored config response.
    // This controls initial mute only; publishing permissions remain mandatory.
    start_audio_off: z.literal(false).optional().default(false),
    // Daily omits its default true value. The exact publish allowlist below is
    // still mandatory, so omission never grants camera or screen-audio access.
    enable_screenshare: z.boolean().optional().default(true),
    // Daily serializes explicit recording=false as the empty recording mode.
    enable_recording: z.union([z.literal(false), z.literal("")]).optional(),
    enable_dialout: z.literal(false).optional(),
    permissions: z.object({ canSend: z.array(z.string()), canAdmin: z.literal(false) }),
  }).passthrough(),
});
export type DailyRoom = z.infer<typeof roomSchema>;
export type DailyRoomIdentity = { room_name: string; domain: string; expires_at: string; provider_room_id: string | null };

export function dailyRoomProperties(room: DailyRoomIdentity) {
  return {
    exp: Math.floor(Date.parse(room.expires_at) / 1000), eject_at_room_exp: false,
    start_video_off: true, start_audio_off: false, enable_screenshare: true,
    enable_prejoin_ui: false, enable_live_captions_ui: false, enable_noise_cancellation_ui: false,
    enable_recording: false, enable_transcription_storage: false, enable_dialout: false,
    enable_knocking: false, enable_video_processing_ui: false,
    permissions: { canSend: [...DAILY_SEND_PERMISSIONS], canAdmin: false },
  };
}

export class DailyApi {
  private config = dailyConfig();

  private async request(path: string, init?: RequestInit): Promise<Response> {
    return dailyRequest(`/rooms${path}`, init);
  }

  private assertIdentity(room: DailyRoomIdentity) {
    if (room.domain !== this.config.domain || !/^rh-daily-[a-f0-9]{32}-[1-9][0-9]?$/.test(room.room_name) ||
        !Number.isFinite(Date.parse(room.expires_at))) throw new DailyError("configuration");
  }

  private async decode(response: Response, expected: DailyRoomIdentity, allowLegacyAudioOnly = false): Promise<DailyRoom> {
    if (!response.ok) throw new DailyError(response.status === 401 || response.status === 403 ? "provider_auth" :
      response.status === 429 ? "provider_rate_limit" : "provider_unavailable");
    let raw;
    try { raw = await response.json(); } catch { throw new DailyError("provider_invalid_response"); }
    const parsed = roomSchema.safeParse(raw);
    if (!parsed.success) throw new DailyError("provider_invalid_response");
    const room = parsed.data;
    // Only the exact previously deployed audio policy is eligible for an in-place
    // upgrade. Broader permissions, identity drift and missing grants fail closed.
    const currentPolicy = room.config.enable_screenshare && hasDailySendPermissions(room.config.permissions.canSend);
    const legacyPolicy = !room.config.enable_screenshare && room.config.permissions.canSend.length === 1 &&
      room.config.permissions.canSend[0] === "audio";
    if (room.name !== expected.room_name || room.url !== `https://${expected.domain}/${expected.room_name}` ||
        (expected.provider_room_id && room.id !== expected.provider_room_id) ||
        room.config.exp !== Math.floor(Date.parse(expected.expires_at) / 1000) ||
        (!currentPolicy && !(allowLegacyAudioOnly && legacyPolicy))) {
      throw new DailyError("provider_invalid_response");
    }
    return room;
  }

  async get(room: DailyRoomIdentity, options: { allowLegacyAudioOnly?: boolean } = {}): Promise<DailyRoom | null> {
    this.assertIdentity(room);
    const response = await this.request(`/${room.room_name}`);
    return response.status === 404 ? null : this.decode(response, room, options.allowLegacyAudioOnly);
  }

  async create(room: DailyRoomIdentity): Promise<DailyRoom> {
    this.assertIdentity(room);
    return this.decode(await this.request("", { method: "POST", body: JSON.stringify({
      name: room.room_name, privacy: "private", properties: dailyRoomProperties(room),
    }) }), room);
  }

  async update(room: DailyRoomIdentity): Promise<DailyRoom> {
    this.assertIdentity(room);
    return this.decode(await this.request(`/${room.room_name}`, { method: "POST", body: JSON.stringify({
      privacy: "private", properties: dailyRoomProperties(room),
    }) }), room);
  }

  async delete(room: DailyRoomIdentity): Promise<void> {
    this.assertIdentity(room);
    const response = await this.request(`/${room.room_name}`, { method: "DELETE" });
    if (!response.ok && response.status !== 404) throw new DailyError(response.status === 401 || response.status === 403 ? "provider_auth" :
      response.status === 429 ? "provider_rate_limit" : "provider_unavailable");
    // Do not claim retirement until the exact provider identity is absent.
    const confirmation = await this.request(`/${room.room_name}`);
    if (confirmation.status !== 404) throw new DailyError("provider_unavailable");
  }
}
