import Daily from "@daily-co/daily-js";
import type { DailyEvent, DailyEventObject, DailyParticipant } from "@daily-co/daily-js";

export type DailyJoinCredential = { provider: "daily"; joinReady: true; roomUrl: string; token: string; expiresAt: string };

/** Camera-less SDK adapter. Tokens stay in memory, never in an iframe URL/storage. */
export function createDailyAudioCall(onPolicyViolation: () => void = () => {}) {
  const call = Daily.createCallObject({ videoSource: false, audioSource: true, startVideoOff: true,
    startAudioOff: false, inputSettings: { audio: { processor: { type: "none" } }, video: { processor: { type: "none" } } } });
  let violated = false;
  function guard() {
    const local = call.participants().local;
    if (!local) return;
    const forbidden = Object.entries(local.tracks).filter(([key, track]) => key !== "audio" && (track?.track || track?.persistentTrack));
    const send = local.permissions?.canSend;
    const admin = local.permissions?.canAdmin;
    const broadPermissions = call.meetingState() === "joined-meeting" &&
      (local.owner || !(send instanceof Set) || send.size !== 1 || !send.has("audio") ||
        (admin !== false && (!(admin instanceof Set) || admin.size > 0)));
    if (!forbidden.length && !broadPermissions) return;
    for (const [, track] of forbidden) { track?.track?.stop(); track?.persistentTrack?.stop(); }
    if (!violated) {
      violated = true; void call.leave().catch(() => {});
      try { onPolicyViolation(); } catch { /* UI callbacks cannot prevent leaving. */ }
    }
  }
  call.on("joined-meeting", guard).on("participant-updated", guard).on("track-started", guard);
  return {
    async join(credential: DailyJoinCredential) {
      if (violated || credential.provider !== "daily" || credential.joinReady !== true ||
        !/^https:\/\/[a-z0-9][a-z0-9-]*\.daily\.co\/rh-daily-[a-f0-9]{32}-[1-9][0-9]?$/.test(credential.roomUrl) ||
        !credential.token || !Number.isFinite(Date.parse(credential.expiresAt)) ||
        Date.parse(credential.expiresAt) <= Date.now() + 10_000 || Date.parse(credential.expiresAt) > Date.now() + 121_000) {
        throw new Error("Fresh meeting access is required. Please rejoin from Robots Helper.");
      }
      try {
        await call.join({ url: credential.roomUrl, token: credential.token,
          videoSource: false, audioSource: true, startVideoOff: true, startAudioOff: false });
        guard();
        if (violated) throw new Error();
      } catch {
        if (!violated) { try { await call.leave(); } catch { /* SDK cleanup is best effort. */ } }
        throw new Error("Could not join the audio meeting. Please rejoin from Robots Helper.");
      }
    },
    setMuted(muted: boolean) { return call.setLocalAudio(!muted); },
    participants(): Record<string, DailyParticipant> { return call.participants(); },
    on(event: DailyEvent, handler: (event: DailyEventObject) => void) { call.on(event, handler); },
    off(event: DailyEvent, handler: (event: DailyEventObject) => void) { call.off(event, handler); },
    leave() { return call.leave(); },
    destroy() { return call.destroy(); },
  };
}
