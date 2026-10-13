"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { guestArriveAtMeeting } from "../../actions";
import { guestCheckStatus } from "./actions";
import { formatGuestAppointment, isGuestBookingAvailable, type GuestMeetingView } from "@/lib/meetings/guest-state";

export default function GuestMeetingClient({ meeting, bookingUid }: { meeting: GuestMeetingView; bookingUid: string }) {
  // A new booking must not reuse admission or a pending response from the old one.
  return <GuestWaitingRoom key={bookingUid} meeting={meeting} bookingUid={bookingUid} />;
}

function GuestWaitingRoom({ meeting, bookingUid }: { meeting: GuestMeetingView; bookingUid: string }) {
  const router = useRouter();
  const [view, setView] = useState(meeting);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const navigationStarted = useRef(false);
  const navigationFailure = useRef<string | null>(null);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const roomPath = `/guest/meeting/${encodeURIComponent(bookingUid)}/room` as Route;

  useEffect(() => {
    if (view.status !== "in_progress" || error) return;
    if (!navigationStarted.current) {
      navigationStarted.current = true;
      // Same tab; the room route checks current admission again before issuing access.
      try { router.replace(roomPath); }
      catch { navigationFailure.current = "Could not open your meeting. Please try connecting again."; }
    }
    // Navigation has no completion promise. If this page stays mounted, offer
    // recovery without repeatedly redirecting or opening another tab.
    const timer = setTimeout(() => {
      setNavigationError(navigationFailure.current ?? "Connecting is taking longer than expected. Please try connecting again.");
    }, navigationFailure.current ? 0 : 15000);
    return () => clearTimeout(timer);
  }, [error, roomPath, router, view.status]);

  useEffect(() => {
    if (meeting.status !== "scheduled") return;
    let cancelled = false;
    void guestArriveAtMeeting(bookingUid).then((result) => {
      if (cancelled) return;
      if (result.ok) { setView(result.meeting); setError(null); }
      else setError(result.error);
    }).catch(() => { if (!cancelled) setError("Could not enter the waiting room. Please try again."); });
    return () => { cancelled = true; };
  }, [bookingUid, meeting.status, retry]);

  useEffect(() => {
    if (!isGuestBookingAvailable(view.status)) return;
    let cancelled = false;
    let checking = false;
    const interval = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const result = await guestCheckStatus(bookingUid);
        if (cancelled) return;
        if (result.ok) {
          setView(result.meeting);
          // A failed arrival cannot be hidden by a successful read of Scheduled.
          if (result.meeting.status !== "scheduled") setError(null);
        } else setError(result.error);
      } catch { if (!cancelled) setError("Connection interrupted. We are checking your meeting again."); }
      finally { checking = false; }
    }, 5000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [bookingUid, view.status]);

  const closed = !isGuestBookingAvailable(view.status);
  const connecting = view.status === "in_progress" && !error && !navigationError;
  const heading = closed ? `Meeting ${view.status === "expired" ? "Expired" : view.status === "cancelled" ? "Cancelled" : "Ended"}`
    : connecting ? "Connecting to your meeting..." : navigationError && !error && view.status === "in_progress" ? "Connection needs attention" : "Robots Helper";
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-8 text-center shadow-lg">
        <h1 className="mb-4 text-2xl font-semibold">{heading}</h1>
        <p className="mb-3 text-base">{view.title}</p>
        {view.startsAt && <p className="mb-6 text-base text-slate-300">Appointment: {formatGuestAppointment(view.startsAt, view.timezone)}</p>}
        <p className="text-base text-slate-300">
          {closed ? "This meeting is no longer available. Please contact the organizer if you need another appointment."
            : view.status === "in_progress" ? "You have been admitted. Your meeting will open here automatically."
            : view.status === "waiting" ? "You are in the waiting room. Your host must admit you before you can join."
            : "Connecting you to the waiting room..."}
        </p>
        {error && <div role="alert" className="mt-4 rounded-xl border border-red-500 p-3 text-base text-red-200">
          {error}
          {view.status === "scheduled" && <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-3 block min-h-11 w-full rounded-lg border border-red-300 px-4">Try again</button>}
        </div>}
        {view.status === "in_progress" && !error && navigationError && <div role="alert" className="mt-4 rounded-xl border border-red-500 p-3 text-base text-red-200">
          {navigationError}
          {/* A full same-tab request also recovers from a failed client router. */}
          <a href={roomPath} className="mt-3 inline-flex min-h-11 items-center underline">Try connecting again</a>
        </div>}
        {closed && <Link href="/guest/join" className="mt-6 inline-flex min-h-11 items-center underline">Find another appointment</Link>}
      </div>
    </main>
  );
}
