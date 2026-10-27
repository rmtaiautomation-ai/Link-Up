import Daily from "@daily-co/daily-js";
import type { DailyEvent, DailyEventObject, DailyParticipant } from "@daily-co/daily-js";
import { DAILY_SEND_PERMISSIONS } from "./media-policy";

export type DailyJoinCredential = { provider: "daily"; joinReady: true; roomUrl: string; token: string; expiresAt: string };

/** Audio-first SDK adapter with explicit screen-video opt-in; never camera capture. */
export function createDailyAudioCall(onPolicyViolation: () => void = () => {}) {
  const call = Daily.createCallObject({ videoSource: false, audioSource: true, startVideoOff: true,
    startAudioOff: false, inputSettings: { audio: { processor: { type: "none" } }, video: { processor: { type: "none" } } } });
  let violated = false;
  let closing = false;
  let screenRequested = false;
  function stopLocalScreenTracks() {
    const tracks = call.participants().local?.tracks;
    for (const state of [tracks?.screenVideo, tracks?.screenAudio]) {
      state?.track?.stop(); state?.persistentTrack?.stop();
    }
  }
  function finishScreenShare() {
    screenRequested = false;
    stopLocalScreenTracks();
  }
  function closeScreenShare() {
    const local = call.participants().local;
    const hasScreen = screenRequested || local?.tracks.screenVideo?.persistentTrack || local?.tracks.screenVideo?.track;
    closing = true;
    try { if (hasScreen) call.stopScreenShare(); }
    finally { finishScreenShare(); }
  }
  function canShareScreen() {
    const send = call.participants().local?.permissions?.canSend;
    return !closing && !violated && call.meetingState() === "joined-meeting" &&
      send instanceof Set && send.has("screenVideo") &&
      typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getDisplayMedia === "function";
  }
  function guard() {
    if (closing) { stopLocalScreenTracks(); return; }
    const local = call.participants().local;
    if (!local) return;
    const forbidden = Object.entries(local.tracks).filter(([key, state]) =>
      key !== "audio" && !(key === "screenVideo" && screenRequested) &&
      [state?.track, state?.persistentTrack].some(track => track && track.readyState !== "ended"));
    const send = local.permissions?.canSend;
    const admin = local.permissions?.canAdmin;
    const broadPermissions = call.meetingState() === "joined-meeting" &&
      (local.owner || !(send instanceof Set) || !send.has("audio") ||
        [...send].some(value => !(DAILY_SEND_PERMISSIONS as readonly string[]).includes(value)) ||
        (admin !== false && (!(admin instanceof Set) || admin.size > 0)));
    if (!forbidden.length && !broadPermissions) return;
    for (const [, track] of forbidden) { track?.track?.stop(); track?.persistentTrack?.stop(); }
    if (!violated) {
      violated = true;
      try { closeScreenShare(); } catch { /* Policy violations must still leave. */ }
      void call.leave().catch(() => {});
      try { onPolicyViolation(); } catch { /* UI callbacks cannot prevent leaving. */ }
    }
  }
  call.on("joined-meeting", guard).on("participant-updated", guard).on("track-started", guard);
  call.on("local-screen-share-stopped", finishScreenShare).on("local-screen-share-canceled", finishScreenShare);
  call.on("nonfatal-error", event => { if (event.type === "screen-share-error") finishScreenShare(); });
  call.on("left-meeting", () => { closing = true; finishScreenShare(); });
  return {
    async join(credential: DailyJoinCredential) {
      if (violated || credential.provider !== "daily" || credential.joinReady !== true ||
        !/^https:\/\/[a-z0-9][a-z0-9-]*\.daily\.co\/rh-daily-[a-f0-9]{32}-[1-9][0-9]?$/.test(credential.roomUrl) ||
        !credential.token || !Number.isFinite(Date.parse(credential.expiresAt)) ||
        Date.parse(credential.expiresAt) <= Date.now() + 10_000 || Date.parse(credential.expiresAt) > Date.now() + 121_000) {
        throw new Error("Fresh meeting access is required. Please rejoin from Robots Helper.");
      }
      try {
        closing = false;
        await call.join({ url: credential.roomUrl, token: credential.token,
          videoSource: false, audioSource: true, startVideoOff: true, startAudioOff: false });
        guard();
        if (violated) throw new Error();
      } catch {
        if (!violated) { try { await call.leave(); } catch { /* SDK cleanup is best effort. */ } }
        throw new Error("Could not join the audio meeting. Please rejoin from Robots Helper.");
      }
    },
    canShareScreen,
    startScreenShare() {
      if (!canShareScreen()) throw new Error("Screen sharing is unavailable in this call or browser.");
      if (screenRequested) return;
      screenRequested = true;
      try {
        // Invoked from a deliberate user action only. No camera or system/tab audio.
        call.startScreenShare({ displayMediaOptions: { video: true, audio: false, systemAudio: "exclude" } });
      } catch {
        finishScreenShare();
        throw new Error("Could not start screen sharing. Please try again.");
      }
    },
    stopScreenShare() {
      try { call.stopScreenShare(); }
      finally { finishScreenShare(); }
    },
    setMuted(muted: boolean) { return call.setLocalAudio(!muted); },
    participants(): Record<string, DailyParticipant> { return call.participants(); },
    on(event: DailyEvent, handler: (event: DailyEventObject) => void) { call.on(event, handler); },
    off(event: DailyEvent, handler: (event: DailyEventObject) => void) { call.off(event, handler); },
    leave() {
      try { closeScreenShare(); } catch { /* Leave must proceed even if capture stop fails. */ }
      return call.leave();
    },
    destroy() {
      try { closeScreenShare(); } catch { /* Destroy must proceed even if capture stop fails. */ }
      return call.destroy();
    },
  };
}
