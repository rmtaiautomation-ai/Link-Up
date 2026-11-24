"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { CallingOverlay } from "@/components/meetings/CallingOverlay";
import * as meetingActions from "@/lib/meetings/actions";
const { endMeeting, sweepStaleSignals, recordMeetingActivity } = meetingActions;
import { useConferenceActivity } from "@/components/meetings/useConferenceActivity";
import { getMeetingDisplayStatus } from "@/lib/meetings/lifecycle";
import { PhoneIcon } from "@/components/icons";
import { ClientAdmissionControls } from "@/components/meetings/ClientAdmissionControls";

type MeetingPageClientProps = {
  dailyEndpoint?: string;
  meetingId: string;
  roomId: string;
  displayName: string;
  email: string;
  meetingType: string;
  isHost: boolean;
  jwt?: string | null;
  meetingStatus?: string;
};

function closeMeetingTab() {
  try {
    if (window.opener && !window.opener.closed) {
      window.opener.focus();
    }
  } catch {
    // Ignore cross-origin opener errors.
  }
  window.close();
}

export function MeetingPageClient({
  dailyEndpoint,
  meetingId,
  roomId,
  displayName,
  email,
  meetingType,
  isHost,
  jwt,
  meetingStatus = "active",
}: MeetingPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [meetingEnded, setMeetingEnded] = useState(false);
  const [endedReason, setEndedReason] = useState<"host_ended" | "user_left" | "expired">("host_ended");
  const [countdown, setCountdown] = useState(3);
  const [isAutoClosing, setIsAutoClosing] = useState(true);
  const [closeAttempted, setCloseAttempted] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(meetingStatus);
  const [endError, setEndError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [cleanupPending, setCleanupPending] = useState(false);
  const endConfirmed = useRef(false);
  const ownEndRequest = useRef(false);
  const terminalObserved = useRef(false);
  const refreshMeeting = useRef<() => Promise<void>>(async () => {});
  const endingRequest = useRef<ReturnType<typeof endMeeting> | null>(null);
  const recordActivity = useCallback(async () => (await recordMeetingActivity(meetingId)).ok, [meetingId]);
  const activity = useConferenceActivity(recordActivity, !meetingEnded && !ending);

  // Synchronize meeting closure in real-time so non-host participants are immediately blocked
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`meeting_status_${meetingId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "meetings",
          filter: `id=eq.${meetingId}`,
        },
        (payload) => {
          const row = payload.new as { status: string; ended_at: string | null };
          setCurrentStatus(row.status);
          if (
            row.status === "ended" ||
            row.status === "cancelled" ||
            row.status === "declined" ||
            row.status === "missed" ||
            Boolean(row.ended_at)
          ) {
            if (!dailyEndpoint && ownEndRequest.current) return;
            terminalObserved.current = true;
            setEndedReason("host_ended");
            setMeetingEnded(true);
          }
        }
      )
      .subscribe();

    // Fallback polling every 4s
    const refresh = async () => {
      if (terminalObserved.current) return;
      try {
        const { data } = await supabase
          .from("meetings")
          .select("status, ended_at, starts_at, ends_at, created_at, last_activity_at")
          .eq("id", meetingId)
          .single();
        if (data) setCurrentStatus(data.status);
        const expired = data && getMeetingDisplayStatus({ status: data.status, endedAt: data.ended_at, startsAt: data.starts_at,
          endsAt: data.ends_at, createdAt: data.created_at, lastActivityAt: data.last_activity_at }) === "past";

        if (
          data?.status === "ended" ||
          data?.status === "cancelled" ||
          data?.status === "declined" ||
          data?.status === "missed" ||
          Boolean(data?.ended_at) ||
          expired
        ) {
          if (!dailyEndpoint && ownEndRequest.current) return;
          terminalObserved.current = true;
          setEndedReason(expired ? "expired" : "host_ended");
          setMeetingEnded(true);
        }
      }
      catch { /* The next poll can recover a transient status-read failure. */ }
    };
    refreshMeeting.current = refresh;
    const pollInterval = setInterval(refresh, 4000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollInterval);
      refreshMeeting.current = async () => {};
    };
  }, [meetingId, dailyEndpoint]);

  // Host sweeps any un-answered signals past 40s to notify offline members and sends 6s ring pulses while ringing
  useEffect(() => {
    if (!isHost || meetingType !== "team_meeting" || ending || meetingEnded) return;

    const pulseInterval = setInterval(() => {
      if (typeof meetingActions.sendRingingPushPulse === "function") {
        void meetingActions.sendRingingPushPulse(meetingId);
      }
    }, 4_000);
    const stopPulseTimer = setTimeout(() => {
      clearInterval(pulseInterval);
    }, 60_000);

    const initialTimer = setTimeout(() => {
      void sweepStaleSignals(meetingId);
    }, 40_000);

    const intervalTimer = setInterval(() => {
      void sweepStaleSignals(meetingId);
    }, 30_000);

    return () => {
      clearInterval(pulseInterval);
      clearTimeout(stopPulseTimer);
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [isHost, meetingType, meetingId, ending, meetingEnded]);

  const tryCloseTab = () => {
    setCloseAttempted(true);
    closeMeetingTab();
  };

  // Smart 3-second auto-close countdown when meeting concludes
  useEffect(() => {
    if (!meetingEnded || !isAutoClosing || cleanupPending) return;

    if (countdown <= 0) {
      const closeTimer = setTimeout(() => {
        setCloseAttempted(true);
        closeMeetingTab();
      }, 0);
      return () => clearTimeout(closeTimer);
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [meetingEnded, isAutoClosing, countdown, cleanupPending]);

  const confirmEnd = async () => {
    if (endConfirmed.current) return true;
    ownEndRequest.current = true;
    if (dailyEndpoint) {
      // Unmount the audio immediately, but do not claim server success yet.
      setEnding(true); setCleanupPending(true); setEndError(null);
      activity.onDisconnected();
    }
    try {
      endingRequest.current ??= endMeeting(meetingId);
      const result = await endingRequest.current;
      if (!result.ok) { setEndError(result.error); return false; }
      endConfirmed.current = true;
      setEndError(null);
      setCleanupPending(false);
      if (dailyEndpoint) {
        terminalObserved.current = true;
        setEndedReason(isHost ? "host_ended" : "user_left"); setMeetingEnded(true);
      }
      return true;
    } catch { setEndError("Could not end the meeting. Please try again."); return false; }
    finally { endingRequest.current = null; ownEndRequest.current = false; }
  };

  const handleLeave = async () => {
    if (terminalObserved.current) return true;
    // Leaving an admitted client appointment disconnects only this participant.
    // The separate End control is responsible for closing it for everyone.
    const leavingClientMeeting = meetingType === "client" && !endConfirmed.current;
    if (meetingType === "call" || (isHost && !leavingClientMeeting)) {
      if (!await confirmEnd()) return false;
    }
    activity.onDisconnected();
    if (leavingClientMeeting) setIsAutoClosing(false);
    setEndedReason(leavingClientMeeting ? "user_left" : isHost ? "host_ended" : "user_left");
    setMeetingEnded(true);
    return true;
  };

  if (meetingEnded) {
    const returnTo = searchParams.get("returnTo") || "/meetings";
    const returnLabel = returnTo.includes("chat") ? "Return to Chat" : "Return to Dashboard";
    const isHostEnded = endedReason === "host_ended";

    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#090f1d] p-6 text-center text-white">
        <div className="relative z-10 flex w-full max-w-xl flex-col items-center rounded-2xl border border-slate-700/80 bg-[#141e30] p-6 sm:p-10">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-red-400/30 bg-red-500/10 text-red-300">
            <PhoneIcon width={36} height={36} className="rotate-[135deg]" />
          </div>

          <h1 className="text-3xl font-bold tracking-tight mb-2">
            {endedReason === "expired" ? "Meeting Expired" : isHostEnded ? "Meeting Ended by Host" : meetingType === "client" ? "You left the meeting" : "Meeting Concluded"}
          </h1>
          <p className="text-slate-400 text-base mb-6 leading-relaxed">
            {endedReason === "expired" ? "The scheduled time has passed and recent conference activity could not be verified." : isHostEnded
              ? "The host has concluded this meeting for all participants."
              : meetingType === "client" ? "You have left the audio. You can rejoin while this meeting is still active." : "You have left the meeting."}
          </p>

          {cleanupPending && <div className="mb-6 w-full rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm">
            <p role={endError ? "alert" : "status"} className={endError ? "text-red-300" : "text-slate-300"}>
              {endError || "The meeting has ended in Robots Helper. Finishing audio service cleanup…"}
            </p>
            {endError && <button className="mt-3 min-h-11 rounded-lg bg-red-600 px-5 py-3 font-semibold" onClick={() => void confirmEnd()}>Retry cleanup</button>}
          </div>}

          {/* Auto-close status banner */}
          <div className="w-full mb-6 p-4 rounded-xl border border-slate-800 bg-slate-900/80 backdrop-blur-sm text-sm">
            {cleanupPending ? <p className="text-slate-400">Auto-close will continue when cleanup is confirmed.</p> : isAutoClosing ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-slate-300">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <span>
                    Closing tab in <strong className="text-white font-semibold font-mono">{countdown}s</strong>...
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAutoClosing(false)}
                  className="text-xs text-slate-400 hover:text-white underline underline-offset-2 transition-colors cursor-pointer"
                >
                  Stay on page
                </button>
              </div>
            ) : (
              <p className="text-slate-400 text-xs">
                Auto-close paused. You can safely close this browser tab anytime.
              </p>
            )}

            {closeAttempted && (
              <p className="mt-2 text-xs text-amber-400/90 pt-2 border-t border-slate-800/80">
                If this tab did not close automatically, please close it using your browser&apos;s tab bar.
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
            {meetingType === "client" && endedReason === "user_left" && <a
              href={`/meetings/${encodeURIComponent(meetingId)}`}
              className="w-full flex-1 rounded-xl bg-blue-700 hover:bg-blue-600 px-5 py-3 text-center font-semibold text-white"
            >Rejoin meeting</a>}
            <button
              type="button"
              onClick={tryCloseTab}
              className="w-full flex-1 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold px-5 py-3 shadow-lg shadow-red-950/40 transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Close Tab</span>
              <span aria-hidden="true" className="text-xs opacity-75 font-mono">✕</span>
            </button>

            <button
              type="button"
              onClick={() => router.replace(returnTo as Route)}
              className="w-full flex-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white font-medium px-5 py-3 border border-slate-800 transition-colors cursor-pointer"
            >
              {returnLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (ending) return <div className="flex min-h-dvh flex-col items-center justify-center bg-[#090f1d] p-6 text-center text-white">
    <div aria-hidden="true" className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-500/10 text-red-400 motion-safe:animate-pulse"><PhoneIcon width={36} height={36} className="rotate-[135deg]" /></div>
    <h1 className="mb-3 text-3xl font-semibold">{endError ? "Could not confirm meeting end" : "Ending meeting…"}</h1>
    {endError ? <><p role="alert" className="mb-6 max-w-md text-red-300">{endError}</p>
      <button className="min-h-11 rounded-lg bg-red-600 px-5 py-3 font-semibold" onClick={() => void confirmEnd()}>Retry ending meeting</button></>
      : <p role="status" className="max-w-md text-slate-400">You’ve left the audio. Confirming the meeting has ended for everyone…</p>}
  </div>;

  return (
    <div className="h-dvh w-full relative">
      {endError && <div role="alert" className="absolute left-4 right-4 top-20 z-50 rounded-xl bg-red-950 p-4 text-base text-red-100">
        {endError} Use End Meeting for All to retry.
      </div>}
      {activity.activityError && !endError && <p role="alert" className="absolute left-4 top-20 z-50 rounded-xl bg-red-950 p-4 text-red-100">Could not verify conference activity. Check your connection.</p>}
      {meetingType === "client" && isHost && ["scheduled", "waiting"].includes(currentStatus) && (
        <div className="absolute top-20 right-4 z-50 max-w-md rounded-xl border border-border bg-surface p-4 text-text">
          <p className="mb-3 text-base">{currentStatus === "waiting" ? "Your client is waiting. Admit them to this meeting." : "Your client has not entered the waiting room yet."}</p>
          {currentStatus === "waiting" && <ClientAdmissionControls meetingId={meetingId} allowJoin={false} />}
        </div>
      )}
      {meetingType === "call" && isHost && <CallingOverlay meetingId={meetingId} />}
      <MeetingRoom
        dailyEndpoint={dailyEndpoint}
        dailyAutoJoin={["call", "team_meeting", "instant"].includes(meetingType) && ["active", "in_progress"].includes(currentStatus)}
        roomId={roomId}
        displayName={displayName}
        email={email}
        jwt={jwt}
        onLeave={handleLeave}
        onJoined={activity.onJoined}
        onDisconnected={() => { activity.onDisconnected(); void refreshMeeting.current(); }}
        controls={{
          isHost,
          removeParticipantEndpoint: dailyEndpoint ? `/api/meetings/${meetingId}/participants/remove` : undefined,
          onEndMeeting: async () => {
            const confirmed = await confirmEnd();
            return confirmed;
          },
        }}
      />
    </div>
  );
}
