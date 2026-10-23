"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyParticipant } from "@daily-co/daily-js";
import type { createDailyAudioCall, DailyJoinCredential } from "@/lib/daily/audio-client";
import { MeetingConnecting } from "./MeetingConnecting";
import { loadDailyAudio, preloadDailyAudio } from "@/lib/daily/preload";

export type DailyAudioRoomProps = {
  endpoint: string;
  autoJoin?: boolean;
  onJoined?: () => void;
  onDisconnected?: () => void;
  onLeave: () => void | boolean | Promise<void | boolean>;
  controls?: { isHost: boolean; onEndMeeting: () => Promise<void | boolean> };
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
  return <><audio ref={ref} autoPlay />{blocked && <button className="min-h-11 rounded border p-3" onClick={() => {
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
  const connecting = !joined && (status === "Connecting…" || (props.autoJoin === true && status === "Ready to join"));
  const [slow, setSlow] = useState(false);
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
    const sync = () => { if (!disposed && call) setParticipants(Object.values(call.participants())); };
    const disconnected = () => {
      clearTimeout(connectionTimer);
      callbacks.current.onDisconnected?.();
      if (!disposed) { setJoined(false); setParticipants([]); setStatus("Disconnected. Rejoin when you are ready."); }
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
      setError(null); setStatus("Connecting…"); setMuted(false); setSlow(false);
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
        await call.join(credential);
      } catch { if (!disposed) failed(); }
    })();
    return () => {
      disposed = true; clearTimeout(connectionTimer); abort.abort(); callbacks.current.onDisconnected?.();
      if (!call) return;
      call.off("joined-meeting", connected); call.off("left-meeting", disconnected); call.off("error", failed);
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
  return <section aria-label="Audio meeting" className="flex h-full flex-col overflow-auto bg-slate-950 p-6 text-white">
    {connecting ? <MeetingConnecting slow={slow} /> : <>
      <h1 className="text-2xl font-semibold">Audio meeting</h1>
      <p role="status" className="my-4 text-base">{status}</p>
    </>}
    {error && <p role="alert" className="mb-4 rounded bg-red-950 p-4">{error}</p>}
    {joined && <ul aria-label="Participants" className="flex-1 space-y-3">
      {participants.map(p => <li key={p.session_id} className="rounded bg-slate-900 p-4">
        {p.user_name || "Participant"}{p.local ? " (you)" : ""}
        {!p.local && p.tracks.audio.persistentTrack && <RemoteAudio track={p.tracks.audio.persistentTrack} />}
      </li>)}
    </ul>}
    <div className="mt-6 flex flex-wrap gap-3">
      {!joined && !connecting && <button disabled={busy} className="min-h-11 rounded bg-blue-700 px-5 py-3 disabled:opacity-50" onClick={() => setAttempt(n => n + 1)}>{joinAttempt ? "Try again" : "Join audio meeting"}</button>}
      {joined && <button disabled={busy} aria-pressed={muted} className="min-h-11 rounded border px-5 py-3" onClick={() => {
        try { callRef.current?.setMuted(!muted); setMuted(!muted); } catch { setError("Could not change your microphone. Please try again."); }
      }}>{muted ? "Unmute microphone" : "Mute microphone"}</button>}
      <button disabled={busy} className="min-h-11 rounded bg-red-700 px-5 py-3" onClick={() => void leave(false)}>Leave meeting</button>
      {props.controls?.isHost && <button disabled={busy} className="min-h-11 rounded border px-5 py-3" onClick={() => void leave(true)}>End meeting</button>}
    </div>
  </section>;
}
