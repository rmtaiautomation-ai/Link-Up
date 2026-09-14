"use client";

import { useEffect, useState, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { answerCall, declineCall } from "@/lib/meetings/actions";
import type { CallSignal } from "@/lib/meetings/types";

export function IncomingCallBanner({
  viewerId,
  initialCalls,
}: {
  viewerId: string;
  initialCalls: CallSignal[];
}) {
  const router = useRouter();
  const [calls, setCalls] = useState<CallSignal[]>(initialCalls);
  const [isPending, startTransition] = useTransition();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // Create an audio element for the ringtone
    // A real app would have a dedicated ringtone file, we use a beep here
    const audio = new Audio("data:audio/wav;base64,UklGRl9vT19XQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YU");
    audio.loop = true;
    audioRef.current = audio;

    return () => {
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (calls.length > 0) {
      // Play ringtone if not already playing
      audioRef.current?.play().catch(() => {
        // Autoplay policy might block this until user interacts
      });
    } else {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.currentTime = 0;
    }
  }, [calls]);

  useEffect(() => {
    const supabase = createClient();
    
    // Subscribe to new incoming calls
    const channel = supabase
      .channel("incoming_calls")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "call_signals",
          filter: `callee_id=eq.${viewerId}`,
        },
        async (payload) => {
          const row = payload.new as { id: string; status: string; meeting_id: string; caller_id: string; callee_id: string; created_at: string; responded_at: string | null; };
          if (row.status !== "ringing") return;
          
          // Fetch caller details
          const { data } = await supabase
            .from("profiles")
            .select("full_name, avatar_url")
            .eq("id", row.caller_id)
            .single();

          const newCall: CallSignal = {
            id: row.id,
            meetingId: row.meeting_id,
            callerId: row.caller_id,
            calleeId: row.callee_id,
            status: row.status,
            createdAt: row.created_at,
            respondedAt: row.responded_at,
            callerName: data?.full_name ?? "Someone",
            callerAvatarUrl: data?.avatar_url ?? null,
            calleeName: null,
          };
          
          setCalls((prev) => [...prev, newCall]);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "call_signals",
          filter: `callee_id=eq.${viewerId}`,
        },
        (payload) => {
          const row = payload.new as { id: string; status: string; meeting_id: string; caller_id: string; callee_id: string; created_at: string; responded_at: string | null; };
          if (row.status !== "ringing") {
            setCalls((prev) => prev.filter((c) => c.id !== row.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [viewerId]);

  if (calls.length === 0) return null;

  const currentCall = calls[0];
  if (!currentCall) return null;

  const handleAnswer = () => {
    startTransition(async () => {
      const res = await answerCall(currentCall.id);
      if (res.ok) {
        setCalls((prev) => prev.filter((c) => c.id !== currentCall.id));
        router.push(`/meetings/${currentCall.meetingId}`);
      }
    });
  };

  const handleDecline = () => {
    startTransition(async () => {
      await declineCall(currentCall.id);
      setCalls((prev) => prev.filter((c) => c.id !== currentCall.id));
    });
  };

  return (
    <div className="fixed top-4 right-4 z-[100] flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-xl bg-slate-900 border border-slate-700 p-4 shadow-2xl animate-in slide-in-from-top-10 fade-in">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white font-bold text-lg animate-pulse shadow-lg shadow-blue-900/50">
          {currentCall.callerName?.charAt(0).toUpperCase() ?? "?"}
        </div>
        <div className="flex flex-col min-w-0">
          <p className="text-sm font-medium text-slate-300 uppercase tracking-wider mb-0.5">Incoming Call</p>
          <p className="text-lg font-bold text-white truncate">{currentCall.callerName}</p>
        </div>
      </div>
      
      <div className="flex gap-2 mt-2">
        <button
          onClick={handleDecline}
          disabled={isPending}
          className="flex-1 rounded-lg bg-slate-800 px-4 py-2.5 font-medium text-white hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          Decline
        </button>
        <button
          onClick={handleAnswer}
          disabled={isPending}
          className="flex-1 rounded-lg bg-green-600 px-4 py-2.5 font-bold text-white hover:bg-green-500 shadow-md shadow-green-900/20 transition-all active:scale-95 disabled:opacity-50"
        >
          Answer
        </button>
      </div>
    </div>
  );
}