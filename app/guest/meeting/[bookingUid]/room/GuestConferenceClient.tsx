"use client";
import { useEffect, useState } from "react";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { guestCheckStatus } from "../actions";

export function GuestConferenceClient({ bookingUid, roomId, jwt, displayName }: {
  bookingUid: string; roomId: string; jwt: string | null; displayName: string;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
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
  if (message || left) return <main className="flex min-h-screen items-center justify-center p-6 text-center">
    <div><h1 className="mb-4 text-2xl font-semibold">{left ? "You left the meeting" : "Meeting unavailable"}</h1>
      {message && <p role="alert" className="mb-6 text-base">{message}</p>}
      <a className="inline-flex min-h-11 items-center underline" href={`/guest/meeting/${encodeURIComponent(bookingUid)}`}>Back to your booking</a>
    </div></main>;
  return <div className="h-dvh"><MeetingRoom roomId={roomId} jwt={jwt} displayName={displayName} email=""
    onLeave={() => { setLeft(true); }} /></div>;
}
