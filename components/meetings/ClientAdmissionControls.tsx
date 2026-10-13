"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import { updateMeetingStatus } from "@/lib/meetings/actions";

export function ClientAdmissionControls({ meetingId, allowJoin = true }: { meetingId: string; allowJoin?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinReady, setJoinReady] = useState(false);
  const admit = async (join: boolean) => {
    setPending(true);
    setError(null);
    const tab = join ? window.open("about:blank", "_blank") : null;
    if (tab) tab.opener = null;
    try {
      const result = await updateMeetingStatus(meetingId, "in_progress");
      if (!result.ok) { tab?.close(); setError(result.error); return; }
      if (join) {
        setJoinReady(true);
        if (tab) tab.location.replace(`/meetings/${meetingId}`);
      }
      router.refresh();
    } catch { tab?.close(); setError("Could not admit the client. Please try again."); }
    finally { setPending(false); }
  };
  return <div className="flex flex-wrap justify-end gap-3">
    {error && <p role="alert" className="w-full text-base text-danger">{error}</p>}
    <button type="button" disabled={pending} onClick={() => void admit(false)}
      className="min-h-12 rounded-[var(--radius-control)] border border-border bg-surface px-4 text-base text-text disabled:opacity-50">{pending ? "Admitting..." : "Admit Client"}</button>
    {allowJoin && <button type="button" disabled={pending} onClick={() => void admit(true)}
      className="min-h-12 rounded-[var(--radius-control)] bg-accent px-5 text-base font-semibold text-accent-fg disabled:opacity-50">Admit &amp; Join Meeting</button>}
    {joinReady && <Link href={`/meetings/${meetingId}` as Route} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center underline">Client admitted — open meeting</Link>}
  </div>;
}
