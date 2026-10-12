"use client";

import { useEffect, useState } from "react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MeetingRoom } from "@/components/meetings/MeetingRoom";
import { CallingOverlay } from "@/components/meetings/CallingOverlay";
import { endMeeting, sweepStaleSignals } from "@/lib/meetings/actions";
import { PhoneIcon } from "@/components/icons";

type MeetingPageClientProps = {
  meetingId: string;
  roomId: string;
  displayName: string;
  email: string;
  meetingType: string;
  isHost: boolean;
  jwt?: string | null;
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
  meetingId,
  roomId,
  displayName,
  email,
  meetingType,
  isHost,
  jwt,
}: MeetingPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [meetingEnded, setMeetingEnded] = useState(false);
  const [endedReason, setEndedReason] = useState<"host_ended" | "user_left">("host_ended");
  const [countdown, setCountdown] = useState(3);
  const [isAutoClosing, setIsAutoClosing] = useState(true);
  const [closeAttempted, setCloseAttempted] = useState(false);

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
          if (
            row.status === "ended" ||
            row.status === "cancelled" ||
            row.status === "declined" ||
            row.status === "missed" ||
            Boolean(row.ended_at)
          ) {
            setEndedReason("host_ended");
            setMeetingEnded(true);
          }
        }
      )
      .subscribe();

    // Fallback polling every 4s
    const pollInterval = setInterval(async () => {
      const { data } = await supabase
        .from("meetings")
        .select("status, ended_at")
        .eq("id", meetingId)
        .single();

      if (
        data?.status === "ended" ||
        data?.status === "cancelled" ||
        data?.status === "declined" ||
        data?.status === "missed" ||
        Boolean(data?.ended_at)
      ) {
        setEndedReason("host_ended");
        setMeetingEnded(true);
      }
    }, 4000);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollInterval);
    };
  }, [meetingId]);

  // Host sweeps any un-answered signals past 40s to notify offline members
  useEffect(() => {
    if (!isHost || meetingType !== "team_meeting") return;

    const initialTimer = setTimeout(() => {
      void sweepStaleSignals(meetingId);
    }, 40_000);

    const intervalTimer = setInterval(() => {
      void sweepStaleSignals(meetingId);
    }, 30_000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [isHost, meetingType, meetingId]);

  const tryCloseTab = () => {
    setCloseAttempted(true);
    closeMeetingTab();
  };

  // Smart 3-second auto-close countdown when meeting concludes
  useEffect(() => {
    if (!meetingEnded || !isAutoClosing) return;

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
  }, [meetingEnded, isAutoClosing, countdown]);

  const handleLeave = async () => {
    if (meetingType === "call" || isHost) {
      await endMeeting(meetingId);
    }
    setEndedReason(isHost ? "host_ended" : "user_left");
    setMeetingEnded(true);
  };

  if (meetingEnded) {
    const returnTo = searchParams.get("returnTo") || "/meetings";
    const returnLabel = returnTo.includes("chat") ? "Return to Chat" : "Return to Dashboard";
    const isHostEnded = endedReason === "host_ended";

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 p-6 text-center text-white relative overflow-hidden">
        {/* Soft background ambient gradient */}
        <div className="absolute inset-0 bg-radial from-slate-900/60 via-slate-950 to-slate-950 pointer-events-none" />

        <div className="relative z-10 max-w-md w-full flex flex-col items-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-500/10 text-red-400 mb-6 border border-red-500/20 shadow-lg shadow-red-950/30 animate-in zoom-in-95">
            <PhoneIcon width={36} height={36} className="rotate-[135deg]" />
          </div>

          <h1 className="text-3xl font-bold tracking-tight mb-2">
            {isHostEnded ? "Meeting Ended by Host" : "Meeting Concluded"}
          </h1>
          <p className="text-slate-400 text-base mb-6 leading-relaxed">
            {isHostEnded
              ? "The host has concluded this meeting for all participants."
              : "You have left the meeting."}
          </p>

          {/* Auto-close status banner */}
          <div className="w-full mb-6 p-4 rounded-xl border border-slate-800 bg-slate-900/80 backdrop-blur-sm text-sm">
            {isAutoClosing ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-slate-300">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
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

  return (
    <div className="h-dvh w-full relative">
      {meetingType === "call" && isHost && <CallingOverlay meetingId={meetingId} />}
      <MeetingRoom
        roomId={roomId}
        displayName={displayName}
        email={email}
        jwt={jwt}
        onLeave={handleLeave}
        controls={{
          isHost,
          onEndMeeting: async () => {
            await endMeeting(meetingId);
            setEndedReason("host_ended");
            setMeetingEnded(true);
          },
        }}
      />
    </div>
  );
}
