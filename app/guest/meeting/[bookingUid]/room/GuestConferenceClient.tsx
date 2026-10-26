"use client";
import { useCallback, useEffect, useState } from "react";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { guestCheckStatus, recordGuestMeetingActivity } from "../actions";
import { useConferenceActivity } from "@/components/meetings/useConferenceActivity";

export function GuestConferenceClient({ bookingUid, roomId, jwt, displayName, dailyEndpoint }: {
  dailyEndpoint?: string;
  bookingUid: string; roomId: string; jwt: string | null; displayName: string;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const recordActivity = useCallback(() => recordGuestMeetingActivity(bookingUid), [bookingUid]);
  const activity = useConferenceActivity(recordActivity, !left && !message);
  useEffect(() => {
    // An explicit leave or failed access check requires deliberate guarded
    // reentry. A later poll must not silently remount an existing credential.
    if (left || message) return;
    let disposed = false;
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await guestCheckStatus(bookingUid);
        if (!disposed) setMessage(!result.ok ? result.error : result.meeting.status !== "in_progress"
          ? "This meeting is no longer available. Please return to your booking." : null);
      } catch { if (!disposed) setMessage("Could not verify meeting access. Please return to your booking and try again."); }
      finally { checking = false; }
    };
    void check();
    const timer = setInterval(check, 5000);
    return () => { disposed = true; clearInterval(timer); };
  }, [bookingUid, left, message]);
  if (message || left) return <main className="flex min-h-dvh items-center justify-center bg-[#090f1d] p-6 text-center text-white">
    <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#141e30] p-6 sm:p-10"><h1 className="mb-4 text-2xl font-semibold tracking-tight">{left ? "You left the meeting" : "Meeting unavailable"}</h1>
      {message && <p role="alert" className="mb-6 text-base leading-relaxed text-slate-300">{message}</p>}
      <a className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-600 px-5 py-3 text-base font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-400" href={`/guest/meeting/${encodeURIComponent(bookingUid)}`}>Back to your booking</a>
    </div></main>;
  return <div className="h-dvh">
    {activity.activityError && <p role="alert" className="absolute top-20 left-4 z-50 rounded-xl bg-red-950 p-4 text-red-100">Could not verify conference activity. Check your connection.</p>}
    <MeetingRoom dailyEndpoint={dailyEndpoint} roomId={roomId} jwt={jwt} displayName={displayName} email=""
    onJoined={activity.onJoined} onDisconnected={activity.onDisconnected}
    onLeave={() => { activity.onDisconnected(); setLeft(true); }} /></div>;
}
