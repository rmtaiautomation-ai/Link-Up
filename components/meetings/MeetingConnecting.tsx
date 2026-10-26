import { MicrophoneIcon } from "@/components/icons";

export function MeetingConnecting({ slow = false }: { slow?: boolean }) {
  return <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
    <div aria-hidden="true" className="relative mb-8 flex h-24 w-24 items-center justify-center rounded-full bg-blue-500/10 text-blue-300">
      <span className="absolute inset-0 rounded-full border-2 border-blue-500/20 border-t-blue-400 motion-safe:animate-spin" />
      <MicrophoneIcon width={32} height={32} />
    </div>
    <div role="status" aria-live="polite">
      <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{slow ? "Still connecting…" : "Connecting to your meeting…"}</h2>
      <p className="mt-3 max-w-sm text-base leading-relaxed text-slate-400">{slow
        ? "This is taking longer than usual. Check your connection and any microphone permission prompt."
        : "Getting your audio ready. Allow microphone access if your browser asks."}</p>
    </div>
    <p className="mt-6 text-sm text-slate-500">You’ll enter automatically when connected.</p>
  </div>;
}
