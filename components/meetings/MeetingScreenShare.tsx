"use client";

import { useEffect, useRef, useState } from "react";
import type { DailyParticipant } from "@daily-co/daily-js";
import { MonitorIcon } from "@/components/icons";
import { meetingButton } from "./MeetingPresentation";

export function screenVideoTrack(participant: DailyParticipant) {
  const state = participant.tracks.screenVideo;
  if (!state || state.state === "off" || state.state === "blocked") return undefined;
  const track = state.track ?? state.persistentTrack;
  return track?.readyState === "live" ? track : undefined;
}

/** A video-only view: microphone playback stays mounted in the participant cards. */
export function MeetingScreenShare({ name, local, track }: { name: string; local: boolean; track: MediaStreamTrack }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blockedTrack, setBlockedTrack] = useState<MediaStreamTrack | null>(null);
  useEffect(() => {
    const video = ref.current!;
    let disposed = false;
    video.srcObject = new MediaStream([track]);
    void video.play().catch(() => { if (!disposed) setBlockedTrack(track); });
    return () => { disposed = true; video.pause(); video.srcObject = null; };
  }, [track]);
  return <figure aria-label={local ? "Your shared screen" : `Shared screen from ${name}`} className="overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1220]">
    <figcaption className="flex min-w-0 items-center gap-2.5 border-b border-slate-800 px-4 py-3 text-base text-slate-200">
      <MonitorIcon className="shrink-0 text-blue-300" /><span className="min-w-0 wrap-anywhere">{local ? "You are sharing your screen" : `${name} is sharing their screen`}</span>
    </figcaption>
    <video ref={ref} autoPlay playsInline muted aria-label={local ? "Preview of your shared screen" : `${name}’s shared screen`}
      className="aspect-video max-h-[58dvh] w-full bg-black object-contain" />
    {blockedTrack === track && <div className="p-3 text-center"><button className={`${meetingButton} border border-blue-400 text-blue-100 hover:bg-blue-500/10`}
      onClick={() => { void ref.current?.play().then(() => setBlockedTrack(null)).catch(() => {}); }}>View shared screen</button></div>}
  </figure>;
}
