"use client";

import { useEffect, useState } from "react";
import { guestArriveAtMeeting } from "../../actions";
import { guestCheckStatus } from "./actions";

export default function GuestMeetingClient({
  meeting,
  bookingUid,
}: {
  meeting: { status: string; room_id: string; client?: { name?: string } };
  bookingUid: string;
}) {
  const [status, setStatus] = useState(meeting.status);

  // 1. Announce arrival
  useEffect(() => {
    if (status === "scheduled") {
      guestArriveAtMeeting(bookingUid).then((res) => {
        if (res.ok && res.status) {
          setStatus(res.status);
        }
      });
    }
  }, [bookingUid, status]);

  // 2. Poll for status changes
  useEffect(() => {
    if (status === "ended" || status === "cancelled" || status === "in_progress") {
      return; // Stop polling if meeting is over or already started
    }

    const interval = setInterval(async () => {
      const newStatus = await guestCheckStatus(bookingUid);
      if (newStatus && newStatus !== status) {
        setStatus(newStatus);
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [bookingUid, status]);

  // Jitsi auto-open or button when in_progress
  useEffect(() => {
    if (status === "in_progress") {
      // We provide a link and automatically try to open it
      const url = `https://meet.jit.si/${meeting.room_id}#config.startWithAudioMuted=false&config.startWithVideoMuted=true&config.disableDeepLinking=true&config.prejoinPageEnabled=false&config.prejoinConfig.enabled=false&config.requireDisplayName=false&userInfo.displayName="${encodeURIComponent(meeting.client?.name || 'Guest')}"`;
      window.open(url, "_blank");
    }
  }, [status, meeting]);

  if (status === "cancelled" || status === "ended") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="text-center p-8 rounded-2xl border border-slate-800 bg-slate-900">
          <h2 className="text-xl font-semibold text-slate-200 mb-2">Meeting {status === "ended" ? "Ended" : "Cancelled"}</h2>
          <p className="text-slate-400">This meeting is no longer active.</p>
        </div>
      </div>
    );
  }

  if (status === "in_progress") {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="text-center p-12 rounded-2xl border border-blue-900 bg-blue-950/20 max-w-md w-full shadow-lg">
          <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto mb-6">
            <div className="w-8 h-8 bg-blue-500 rounded-full animate-pulse"></div>
          </div>
          <h2 className="text-2xl font-bold text-slate-100 mb-3 tracking-tight">Meeting in Progress</h2>
          <p className="text-slate-400 mb-8 leading-relaxed">
            The meeting has opened in a new browser tab. You can safely close this window when you&apos;re done.
          </p>
          <a
            href={`https://meet.jit.si/${meeting.room_id}#config.startWithAudioMuted=false&config.startWithVideoMuted=true&config.disableDeepLinking=true&config.prejoinPageEnabled=false&config.prejoinConfig.enabled=false&config.requireDisplayName=false&userInfo.displayName="${encodeURIComponent(meeting.client?.name || 'Guest')}"`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
          >
            Open Meeting Tab Again
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-500/10 rounded-full blur-[100px] pointer-events-none" />
      
      <div className="text-center p-12 rounded-3xl border border-slate-800/60 bg-slate-900/80 backdrop-blur-xl max-w-md w-full shadow-2xl relative z-10">
        <h1 className="text-2xl font-bold text-slate-100 mb-6 tracking-tight">Robots Helper</h1>
        
        <div className="bg-slate-800/50 rounded-xl p-6 mb-8 border border-slate-700/50">
          <p className="text-slate-300 font-medium text-lg">You&apos;re in the right place.</p>
          <p className="text-slate-400 mt-2">Your meeting will begin shortly.</p>
        </div>

        <div className="flex justify-center items-center space-x-2 h-8">
          <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-[bounce_1.4s_infinite_ease-in-out_both] [animation-delay:-0.32s]"></div>
          <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-[bounce_1.4s_infinite_ease-in-out_both] [animation-delay:-0.16s]"></div>
          <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-[bounce_1.4s_infinite_ease-in-out_both]"></div>
        </div>
      </div>
    </div>
  );
}
