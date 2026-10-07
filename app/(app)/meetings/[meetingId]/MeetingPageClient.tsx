"use client";

import { useEffect, useState } from "react";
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

  const handleLeave = async () => {
    if (meetingType === "call") {
      await endMeeting(meetingId);
    }
    const returnTo = searchParams.get("returnTo");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    router.replace((returnTo || "/meetings") as any);
  };

  if (meetingEnded) {
    const returnTo = searchParams.get("returnTo") || "/meetings";
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 p-6 text-center text-white">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-red-500/20 text-red-400 mb-6 border border-red-500/30 animate-in zoom-in-95">
          <PhoneIcon width={36} height={36} className="rotate-[135deg]" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight mb-2">Meeting Ended by Host</h1>
        <p className="text-slate-400 max-w-md mb-8">
          The host has concluded this meeting for all participants.
        </p>
        <button
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onClick={() => router.replace(returnTo as any)}
          className="rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium px-6 py-3 border border-slate-700 transition-colors cursor-pointer"
        >
          Return to Meetings
        </button>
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
          }
        }}
      />
    </div>
  );
}