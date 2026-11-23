import type { ActionResult } from "@/lib/members/errors";
import type { RoomInfo } from "./types";
import { openPendingMeetingTab } from "./pending-tab";

export const DEFAULT_MIN_OUTGOING_RING_MS = 5_000;

/**
 * Starts the standard US outgoing ringback tone (440Hz + 480Hz) directly inside
 * the user's click/tap gesture so mobile phones (iOS/Android), laptops, and
 * desktops play the ringing audio immediately while placing a call.
 */
function startGestureRingback(): () => void {
  if (typeof window === "undefined") return () => {};
  const AudioContextClass =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return () => {};

  let ctx: AudioContext | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    if (interval) {
      clearInterval(interval);
      interval = null;
    }
    if (ctx) {
      const current = ctx;
      ctx = null;
      void current.close().catch(() => {});
    }
  };

  try {
    ctx = new AudioContextClass();
    const playTone = () => {
      if (!ctx || ctx.state === "closed") return;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.value = 440;
      osc2.type = "sine";
      osc2.frequency.value = 480;

      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.setValueAtTime(0.1, ctx.currentTime + 1.9);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.0);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(ctx.currentTime);
      osc2.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 2.0);
      osc2.stop(ctx.currentTime + 2.0);
    };

    playTone();
    interval = setInterval(playTone, 3500);
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  } catch {
    stop();
  }

  return stop;
}

/** Outgoing feedback appears in the click handler, before any server work. */
export async function openOutgoingCall(
  calleeName: string,
  create: () => Promise<ActionResult & { data?: RoomInfo }>,
  returnTo: string,
  options?: { minRingMs?: number },
) {
  const stopRing = startGestureRingback();
  const tab = openPendingMeetingTab({ calleeName });
  const minRingMs = options?.minRingMs ?? 0;
  const minRingPromise =
    minRingMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, minRingMs)) : Promise.resolve();

  try {
    const result = await create();
    if (!result.ok || !result.data) {
      stopRing();
      tab?.close();
      return { ok: false as const, error: result.ok ? "Could not start this call." : result.error };
    }
    await minRingPromise;
    stopRing();
    const url = `/meetings/${result.data.meetingId}?outgoing=1&returnTo=${encodeURIComponent(returnTo)}`;
    if (tab && !tab.closed) tab.location.href = url;
    else window.open(url, "_blank");
    return { ok: true as const };
  } catch {
    stopRing();
    tab?.close();
    return { ok: false as const, error: "Could not start this call. Check your connection and try again." };
  }
}
