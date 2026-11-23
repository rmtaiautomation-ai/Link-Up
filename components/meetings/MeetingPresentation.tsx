import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { MicrophoneIcon, MonitorIcon, PhoneIcon } from "@/components/icons";

export const meetingButton = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-4 py-3 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400 disabled:cursor-not-allowed disabled:opacity-50";

export function MeetingHeader({ status, connected = false, durationText }: { status?: string; connected?: boolean; durationText?: string }) {
  return <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-800 px-5 py-4 sm:px-8 sm:py-5">
    <div className="flex items-center gap-3 sm:gap-5">
      <span className="flex items-center gap-2.5 font-semibold tracking-tight"><Logo size={32} /><span className="hidden sm:inline">Robots Helper</span></span>
      <span aria-hidden="true" className="hidden h-6 w-px bg-slate-700 sm:block" />
      <h1 className="text-base font-medium text-slate-200">Audio meeting</h1>
    </div>
    {status && <p role="status" className="flex min-w-0 items-center gap-2.5 text-base text-slate-300">
      <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-500"}`} />
      <span>{status}</span>
      {durationText && (
        <span
          aria-label={`Call duration ${durationText}`}
          className="ml-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-sm font-semibold text-emerald-300"
        >
          {durationText}
        </span>
      )}
    </p>}
  </header>;
}

const avatarColors = ["bg-blue-600", "bg-teal-700", "bg-indigo-600", "bg-violet-600", "bg-cyan-700"];

export function MeetingParticipant({ name, local, compact = false, children }: { name: string; local: boolean; compact?: boolean; children?: ReactNode }) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase() || "P";
  const color = avatarColors[Array.from(name).reduce((total, letter) => total + letter.codePointAt(0)!, 0) % avatarColors.length];
  return <li className={`flex min-w-0 items-center justify-center rounded-2xl border border-slate-700/80 bg-[#141e30] shadow-sm ${compact ? "flex-col gap-3 px-4 py-4" : "flex-col gap-5 px-5 py-8 sm:min-h-[clamp(16rem,44dvh,28rem)] sm:px-8 sm:py-12"}`}>
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full font-medium text-white ${compact ? "h-12 w-12 text-xl" : "h-20 w-20 text-4xl sm:h-32 sm:w-32 sm:text-6xl"} ${color}`}>{initial}</span>
    <span className={`max-w-full text-center font-medium leading-snug wrap-anywhere ${compact ? "text-base" : "text-lg sm:text-xl"}`}>{name}{local ? " (you)" : ""}</span>
    {children}
  </li>;
}

export function MeetingToolbar({ joined, connecting, muted, busy, retry, isHost, onJoin, onMute, onLeave, onEnd, screenShare }: {
  joined: boolean; connecting: boolean; muted: boolean; busy: boolean; retry: boolean; isHost: boolean;
  onJoin: () => void; onMute: () => void; onLeave: () => void; onEnd: () => void;
  screenShare?: { available: boolean; active: boolean; pending: boolean; onToggle: () => void };
}) {
  return <footer aria-label="Meeting controls" className="grid shrink-0 gap-3 border-t border-slate-800 bg-[#0b1220] px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8 sm:pt-5 xl:grid-cols-[1fr_auto_1fr] xl:items-center">
    <div className="flex flex-wrap items-center justify-center gap-3 xl:col-start-2">
      {!joined && !connecting && <button disabled={busy} className={`${meetingButton} bg-blue-600 text-white hover:bg-blue-500`} onClick={onJoin}><MicrophoneIcon />{retry ? "Try again" : "Join audio meeting"}</button>}
      {joined && <button disabled={busy} aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} className={`${meetingButton} border border-slate-600 bg-slate-800/70 text-slate-100 hover:bg-slate-700`} onClick={onMute}>
        <span className="relative"><MicrophoneIcon />{muted && <span aria-hidden="true" className="absolute top-2 left-0 h-0.5 w-6 -rotate-45 bg-current" />}</span>
        <span>{muted ? "Unmute" : "Mute"}<span className="sr-only sm:not-sr-only"> microphone</span></span>
      </button>}
      {joined && screenShare && <button disabled={busy || screenShare.pending || (!screenShare.available && !screenShare.active)}
        aria-label={screenShare.active ? "Stop sharing" : "Share screen"} aria-pressed={screenShare.active}
        title={!screenShare.available && !screenShare.active ? "Screen sharing is not available in this browser or call. You can still view shared screens." : undefined}
        className={`${meetingButton} border ${screenShare.active ? "border-blue-400 bg-blue-500/15 text-blue-100 hover:bg-blue-500/25" : "border-slate-600 bg-slate-800/70 text-slate-100 hover:bg-slate-700"}`}
        onClick={screenShare.onToggle}><MonitorIcon /><span>{screenShare.active ? "Stop sharing" : <>Share<span className="sr-only sm:not-sr-only"> screen</span></>}</span>
      </button>}
      <button disabled={busy} aria-label="Leave meeting" className={`${meetingButton} bg-red-600 text-white hover:bg-red-500`} onClick={onLeave}><PhoneIcon className="rotate-[135deg]" /><span>Leave<span className="sr-only sm:not-sr-only"> meeting</span></span></button>
    </div>
    {isHost && <button disabled={busy} className={`${meetingButton} justify-self-center border border-red-400/70 text-red-300 hover:bg-red-500/10 xl:col-start-3 xl:justify-self-end`} onClick={onEnd}>End meeting</button>}
  </footer>;
}
