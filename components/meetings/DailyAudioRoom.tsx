"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyEventObject, DailyParticipant } from "@daily-co/daily-js";
import type { createDailyAudioCall, DailyJoinCredential } from "@/lib/daily/audio-client";
import { MeetingConnecting } from "./MeetingConnecting";
import { loadDailyAudio, preloadDailyAudio } from "@/lib/daily/preload";
import { MicrophoneIcon } from "@/components/icons";
import { MeetingHeader, MeetingParticipant, MeetingToolbar, meetingButton } from "./MeetingPresentation";
import { MeetingScreenShare, screenVideoTrack } from "./MeetingScreenShare";

export type DailyAudioRoomProps = {
  endpoint: string;
  autoJoin?: boolean;
  onJoined?: () => void;
  onDisconnected?: () => void;
  onLeave: () => void | boolean | Promise<void | boolean>;
  controls?: { isHost: boolean; removeParticipantEndpoint?: string; onEndMeeting: () => Promise<void | boolean> };
};
type AudioCall = ReturnType<typeof createDailyAudioCall>;
function RemoteAudio({ track }: { track: MediaStreamTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const audio = ref.current!;
    audio.srcObject = new MediaStream([track]);
    void audio.play().catch(() => setBlocked(true));
    return () => { audio.pause(); audio.srcObject = null; };
  }, [track]);
  return <><audio ref={ref} autoPlay />{blocked && <button className={`${meetingButton} border border-blue-400 text-blue-200 hover:bg-blue-500/10`} onClick={() => {
    void ref.current?.play().then(() => setBlocked(false)).catch(() => {});
  }}>Enable meeting audio</button>}</>;
}

export function DailyAudioRoom(props: DailyAudioRoomProps) {
  // The caller's room mounts while ringing, before autoJoin becomes true.
  useEffect(() => { preloadDailyAudio(); }, []);
  const callbacks = useRef(props);
  useEffect(() => { callbacks.current = props; });
  const callRef = useRef<AudioCall | null>(null);
  const cleanup = useRef<Promise<unknown>>(Promise.resolve());
  const [attempt, setAttempt] = useState(0);
  const joinAttempt = attempt + (props.autoJoin ? 1 : 0);
  const [status, setStatus] = useState("Ready to join");
  const [joined, setJoined] = useState(false);
  const [participants, setParticipants] = useState<DailyParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [localScreenActive, setLocalScreenActive] = useState(false);
  const [sharePending, setSharePending] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const shareRequestPending = useRef(false);
  const connecting = !joined && (status === "Connecting…" || (props.autoJoin === true && status === "Ready to join"));
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!joined) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [joined]);
  useEffect(() => {
    if (!connecting) return;
    const timer = setTimeout(() => setSlow(true), 10_000);
    return () => clearTimeout(timer);
  }, [connecting, joinAttempt]);
  useEffect(() => {
    if (!joinAttempt) return;
    let disposed = false;
    let failedAttempt = false;
    let call: AudioCall | undefined;
    const abort = new AbortController();
    const sync = () => {
      if (!disposed && call) {
        setParticipants(Object.values(call.participants()));
        setCanShare(call.canShareScreen());
      }
    };
    const finishShareRequest = () => { shareRequestPending.current = false; setSharePending(false); };
    const screenStarted = () => {
      if (disposed || failedAttempt) return;
      finishShareRequest(); setLocalScreenActive(true); setShareError(null); sync();
    };
    const screenStopped = () => {
      if (disposed) return;
      finishShareRequest(); setLocalScreenActive(false); sync();
    };
    const screenError = (event: DailyEventObject) => {
      if (disposed || event.action !== "nonfatal-error" || event.type !== "screen-share-error") return;
      screenStopped(); setShareError("Could not share your screen. Check your browser permissions and try again. Your audio call is still connected.");
    };
    const disconnected = () => {
      clearTimeout(connectionTimer);
      callbacks.current.onDisconnected?.();
      if (!disposed) {
        setJoined(false); setParticipants([]); setStatus("Disconnected. Rejoin when you are ready.");
        finishShareRequest(); setLocalScreenActive(false); setCanShare(false); setShareError(null);
      }
    };
    const failed = () => {
      if (failedAttempt || disposed) return;
      failedAttempt = true;
      abort.abort();
      disconnected();
      if (!disposed) setError("Could not connect to meeting audio. Allow microphone access and check your connection, then rejoin.");
      if (call) void call.leave().catch(() => {});
    };
    const connected = () => {
      if (disposed || failedAttempt) { if (call) void call.leave().catch(() => {}); return; }
      clearTimeout(connectionTimer);
      setJoined(true); setStatus("Connected"); sync(); callbacks.current.onJoined?.();
    };
    const connectionTimer = setTimeout(failed, 45_000);
    void (async () => {
      setError(null); setStatus("Connecting…"); setMuted(false); setSlow(false); setShareError(null);
      finishShareRequest(); setLocalScreenActive(false); setCanShare(false);
      try {
        // Credentials are fetched on accepted-call entry and each deliberate retry, never from a
        // URL, browser storage or the server-rendered page payload.
        // Download code alongside access checks. Importing does not open devices;
        // creating/joining the call still waits for fresh authorized credentials.
        const [response, sdk] = await Promise.all([
          fetch(props.endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
            body: "{}", credentials: "same-origin", cache: "no-store", redirect: "error", signal: abort.signal }),
          loadDailyAudio(),
        ]);
        if (response.status !== 200) throw new Error("Join unavailable");
        const credential = await response.json() as DailyJoinCredential;
        await cleanup.current;
        if (disposed || failedAttempt) return;
        call = sdk.createDailyAudioCall(failed); callRef.current = call;
        call.on("joined-meeting", connected); call.on("left-meeting", disconnected);
        call.on("error", failed); call.on("participant-joined", sync); call.on("participant-updated", sync);
        call.on("participant-left", sync); call.on("track-started", sync); call.on("track-stopped", sync);
        call.on("local-screen-share-started", screenStarted); call.on("local-screen-share-stopped", screenStopped);
        call.on("local-screen-share-canceled", screenStopped); call.on("nonfatal-error", screenError);
        await call.join(credential);
      } catch { if (!disposed) failed(); }
    })();
    return () => {
      disposed = true; clearTimeout(connectionTimer); abort.abort(); callbacks.current.onDisconnected?.();
      if (!call) return;
      call.off("joined-meeting", connected); call.off("left-meeting", disconnected); call.off("error", failed);
      call.off("local-screen-share-started", screenStarted); call.off("local-screen-share-stopped", screenStopped);
      call.off("local-screen-share-canceled", screenStopped); call.off("nonfatal-error", screenError);
      for (const event of ["participant-joined", "participant-updated", "participant-left", "track-started", "track-stopped"] as const) call.off(event, sync);
      if (callRef.current === call) callRef.current = null;
      const old = call;
      cleanup.current = old.leave().catch(() => {}).then(() => old.destroy()).catch(() => {});
    };
  }, [joinAttempt, props.endpoint]);
  const leave = async (end: boolean) => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      if (end && await callbacks.current.controls?.onEndMeeting() === false) throw new Error();
      if (await callbacks.current.onLeave() === false) throw new Error();
      await callRef.current?.leave();
    } catch { setError("Could not finish leaving the meeting. Please try again."); }
    finally { setBusy(false); }
  };
  const shares = participants.flatMap(participant => {
    const track = screenVideoTrack(participant);
    return track ? [{ participant, track }] : [];
  });
  const sharing = localScreenActive || shares.some(share => share.participant.local);
  const removeParticipant = async (participant: DailyParticipant) => {
    const controls = callbacks.current.controls;
    if (!joined || busy || participant.local || !controls?.isHost || !controls.removeParticipantEndpoint) return;
    if (!window.confirm(`Remove ${participant.user_name || "this participant"} from the meeting? They can rejoin while the meeting remains open.`)) return;
    setBusy(true); setRemoving(participant.session_id); setError(null);
    try {
      const response = await fetch(controls.removeParticipantEndpoint, { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId: participant.session_id }),
        cache: "no-store", redirect: "error" });
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error();
    } catch { setError("Could not remove the participant. Check whether they are still in the meeting and try again."); }
    finally { setRemoving(null); setBusy(false); }
  };
  const toggleScreenShare = () => {
    if (!joined || busy || shareRequestPending.current || !callRef.current) return;
    setShareError(null); shareRequestPending.current = true; setSharePending(true);
    try {
      // Do not await other work before starting: the browser needs this click's user activation.
      if (sharing) callRef.current.stopScreenShare();
      else callRef.current.startScreenShare();
    } catch {
      shareRequestPending.current = false; setSharePending(false);
      setShareError(sharing ? "Could not stop screen sharing. Try again or use your browser’s Stop sharing control."
        : "Could not start screen sharing. Check your browser permissions and try again.");
    }
  };
  const formatElapsed = (totalSeconds: number) => {
    const s = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) {
      return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${rem.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${rem.toString().padStart(2, "0")}`;
  };
  return <section aria-label="Audio meeting" className="flex h-full min-h-0 flex-col overflow-hidden bg-[#090f1d] text-white">
    <MeetingHeader status={connecting ? undefined : status} connected={joined} durationText={joined ? formatElapsed(elapsedSeconds) : undefined} />
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-6 sm:px-8 sm:py-8">
      {error && <p role="alert" className="mx-auto mb-6 w-full max-w-3xl rounded-xl border border-red-400/40 bg-red-950/70 p-4 text-base leading-relaxed text-red-100">{error}</p>}
      {shareError && <p role="alert" className="mx-auto mb-4 w-full max-w-3xl rounded-xl border border-amber-400/40 bg-amber-950/40 p-4 text-base text-amber-100">{shareError}</p>}
      {sharePending && <p role="status" className="mx-auto mb-4 text-center text-base text-slate-300">{sharing ? "Stopping screen sharing…" : "Choose a screen or window in your browser to start sharing."}</p>}
      {connecting ? <MeetingConnecting slow={slow} /> : joined ? <div className={`mx-auto w-full max-w-7xl ${shares.length ? "space-y-5" : "my-auto"}`}>
        {shares.map(({ participant, track }) => <MeetingScreenShare key={participant.session_id} name={participant.user_name || "Participant"} local={participant.local} track={track} />)}
        <ul aria-label="Participants" className={`mx-auto grid w-full gap-4 sm:gap-5 ${shares.length ? "grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]" : `grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] ${participants.length === 1 ? "max-w-xl" : participants.length === 2 ? "max-w-5xl" : "max-w-7xl"}`}`}>
        {participants.map(p => <MeetingParticipant key={p.session_id} name={p.user_name || "Participant"} local={p.local} compact={shares.length > 0}>
          {!p.local && p.tracks.audio.persistentTrack && <RemoteAudio track={p.tracks.audio.persistentTrack} />}
          {!p.local && props.controls?.isHost && props.controls.removeParticipantEndpoint && <button type="button"
            aria-label={`Remove ${p.user_name || "participant"}`} disabled={busy}
            onClick={() => void removeParticipant(p)}
            className={`${meetingButton} border border-red-400/70 text-red-200 hover:bg-red-500/10 disabled:opacity-50`}>
            {removing === p.session_id ? "Removing…" : "Remove participant"}
          </button>}
        </MeetingParticipant>)}
        </ul>
      </div> : <div className="m-auto flex max-w-md flex-col items-center px-4 py-10 text-center">
        <span aria-hidden="true" className="mb-6 flex h-24 w-24 items-center justify-center rounded-full border border-slate-700 bg-slate-800/60 text-blue-300"><MicrophoneIcon width={36} height={36} /></span>
        <h2 className="text-2xl font-semibold tracking-tight">{joinAttempt ? "Let’s reconnect" : "Your audio meeting"}</h2>
        <p className="mt-3 text-base leading-relaxed text-slate-400">{joinAttempt ? "Try again when you’re ready to return to the conversation." : "Join when you’re ready to talk."}</p>
      </div>}
    </div>
    <MeetingToolbar joined={joined} connecting={connecting} muted={muted} busy={busy} retry={Boolean(joinAttempt)} isHost={Boolean(props.controls?.isHost)}
      screenShare={{ available: canShare, active: sharing, pending: sharePending, onToggle: toggleScreenShare }}
      onJoin={() => setAttempt(n => n + 1)} onMute={() => {
        try { callRef.current?.setMuted(!muted); setMuted(!muted); } catch { setError("Could not change your microphone. Please try again."); }
      }} onLeave={() => void leave(false)} onEnd={() => void leave(true)} />
  </section>;
}
