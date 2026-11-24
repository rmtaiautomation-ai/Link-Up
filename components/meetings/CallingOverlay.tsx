"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import * as meetingActions from "@/lib/meetings/actions";
const { cancelCall, missCall } = meetingActions;
import type { CallSignal } from "@/lib/meetings/types";
import { CallingPlaceholder } from "./CallingPlaceholder";
import { meetingButton } from "./MeetingPresentation";

export function CallingOverlay({ meetingId }: { meetingId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = searchParams.get("returnTo") || "/meetings";
  const [signal, setSignal] = useState<CallSignal | null>(null);
  const [calleeName, setCalleeName] = useState<string>("Someone");
  const [isCancelling, setIsCancelling] = useState(false);
  const [signalUnavailable, setSignalUnavailable] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ringbackIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const stopRingback = useCallback(() => {
    if (ringbackIntervalRef.current) {
      clearInterval(ringbackIntervalRef.current);
      ringbackIntervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startRingback = useCallback(() => {
    stopRingback();
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    try {
      const ctx = new AudioContextClass();
      audioCtxRef.current = ctx;

      const playRingbackTone = () => {
        if (ctx.state === "closed") return;
        
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        
        // US Standard Ringback (440Hz + 480Hz)
        osc1.type = "sine";
        osc1.frequency.value = 440;
        osc2.type = "sine";
        osc2.frequency.value = 480;
        
        gain.gain.setValueAtTime(0.1, ctx.currentTime);
        gain.gain.setValueAtTime(0.1, ctx.currentTime + 1.9);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 2.0);
        
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        
        osc1.start(ctx.currentTime);
        osc2.start(ctx.currentTime);
        osc1.stop(ctx.currentTime + 2.0);
        osc2.stop(ctx.currentTime + 2.0);
      };

      playRingbackTone();
      ringbackIntervalRef.current = setInterval(playRingbackTone, 6000);
      
      if (ctx.state === "suspended") ctx.resume();
    } catch (err) {
      console.error("Audio API error:", err);
    }
  }, [stopRingback]);

  useEffect(() => {
    if (signal?.status === "ringing") {
      startRingback();
      const pulseTimer = setInterval(() => {
        if (typeof meetingActions.sendRingingPushPulse === "function") {
          void meetingActions.sendRingingPushPulse(meetingId);
        }
      }, 7000);
      return () => {
        clearInterval(pulseTimer);
        stopRingback();
      };
    } else {
      stopRingback();
    }
    return stopRingback;
  }, [signal?.status, meetingId, startRingback, stopRingback]);

  useEffect(() => {
    const supabase = createClient();
    
    // Fetch initial status and callee name
    async function load() {
      const { data } = await supabase
        .from("call_signals")
        .select("*, callee:profiles!callee_id(full_name)")
        .eq("meeting_id", meetingId)
        .maybeSingle();
        
      if (data) {
        setSignal(data as unknown as CallSignal);
        if (data.callee) {
          const callee = data.callee as unknown as { full_name: string | null };
          if (callee.full_name) {
            setCalleeName(callee.full_name);
          }
        }
        
        // Start 60s timeout if it's still ringing and hasn't been handled yet
        if (data.status === "ringing") {
          const elapsed = Date.now() - new Date(data.created_at).getTime();
          const remaining = Math.max(0, 60_000 - elapsed);
          
          if (remaining > 0) {
            timeoutRef.current = setTimeout(() => {
              missCall(data.id);
              router.replace(returnTo as Route);
            }, remaining);
          } else {
            // Already expired
            missCall(data.id);
            router.replace(returnTo as Route);
          }
        }
      } else { setSignalUnavailable(true); }
    }
    void load().catch(() => setSignalUnavailable(true));

    // Subscribe to changes
    const channel = supabase
      .channel(`call_signal:${meetingId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "call_signals",
          filter: `meeting_id=eq.${meetingId}`,
        },
        (payload) => {
          const row = payload.new as unknown as CallSignal;
          setSignal(row);
          if (row.status !== "ringing" && timeoutRef.current) {
            clearTimeout(timeoutRef.current);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [meetingId, router, returnTo]);

  if (!signal) return (
    <div className="absolute inset-0 z-50 flex flex-col bg-[#090f1d]">
      {signalUnavailable ? <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-white">
        <p>Could not load this call. Check your connection and try again.</p>
        <button className={`${meetingButton} border border-slate-600 bg-slate-800 hover:bg-slate-700`} onClick={() => router.refresh()}>Try again</button>
      </div> : <CallingPlaceholder />}
    </div>
  );

  // Once answered, the overlay disappears and the selected audio provider takes over.
  if (signal.status === "answered") return null;

  const handleCancel = async () => {
    if (!signal) return;
    setIsCancelling(true);
    await cancelCall(signal.id);
    router.replace(returnTo as Route);
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#090f1d] p-6 text-center text-white">
      <div className="mb-8 flex h-36 w-36 items-center justify-center rounded-full border border-blue-400/20 bg-blue-500/10 motion-safe:animate-pulse">
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-blue-600 text-5xl font-medium">
          {calleeName.charAt(0).toUpperCase()}
        </div>
      </div>
      
      <h2 className="mb-2 max-w-lg text-2xl font-semibold tracking-tight wrap-anywhere">Calling {calleeName}...</h2>
      
      <p className="text-slate-400 mb-12">
        {signal.status === "declined" && "Call declined"}
        {signal.status === "missed" && "No answer"}
        {signal.status === "cancelled" && "Call cancelled"}
        {signal.status === "ringing" && "Waiting for answer..."}
      </p>

      {signal.status === "ringing" ? (
        <button
          onClick={handleCancel}
          disabled={isCancelling}
          className={`${meetingButton} bg-red-600 px-8 text-white hover:bg-red-500`}
        >
          {isCancelling ? "Cancelling..." : "Cancel"}
        </button>
      ) : (
        <button
          onClick={() => {
            try {
              if (window.opener && !window.opener.closed) {
                window.opener.focus();
              }
            } catch {
              // Ignore cross-origin opener errors
            }
            window.close();
            router.replace(returnTo as Route);
          }}
          className={`${meetingButton} border border-slate-600 bg-slate-800 px-8 hover:bg-slate-700`}
        >
          Close Tab
        </button>
      )}
    </div>
  );
}
