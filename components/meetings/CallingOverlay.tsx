"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cancelCall, missCall } from "@/lib/meetings/actions";
import type { CallSignal } from "@/lib/meetings/types";

export function CallingOverlay({ meetingId }: { meetingId: string }) {
  const router = useRouter();
  const [signal, setSignal] = useState<CallSignal | null>(null);
  const [calleeName, setCalleeName] = useState<string>("Someone");
  const [isCancelling, setIsCancelling] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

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
        
        // Start 30s timeout if it's still ringing and hasn't been handled yet
        if (data.status === "ringing") {
          const elapsed = Date.now() - new Date(data.created_at).getTime();
          const remaining = Math.max(0, 30_000 - elapsed);
          
          if (remaining > 0) {
            timeoutRef.current = setTimeout(() => {
              missCall(data.id);
              router.replace("/meetings");
            }, remaining);
          } else {
            // Already expired
            missCall(data.id);
            router.replace("/meetings");
          }
        }
      }
    }
    load();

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
  }, [meetingId, router]);

  if (!signal) return null; // Still loading

  // Once answered, the overlay disappears and the Jitsi room underneath takes over
  if (signal.status === "answered") return null;

  const handleCancel = async () => {
    if (!signal) return;
    setIsCancelling(true);
    await cancelCall(signal.id);
    router.replace("/meetings");
  };

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-900 text-white backdrop-blur-md rounded-lg">
      <div className="flex h-32 w-32 items-center justify-center rounded-full bg-blue-600/20 mb-8 animate-pulse">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-blue-600 font-bold text-4xl shadow-xl">
          {calleeName.charAt(0).toUpperCase()}
        </div>
      </div>
      
      <h2 className="text-2xl font-semibold mb-2">Calling {calleeName}...</h2>
      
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
          className="rounded-full bg-red-600 px-8 py-3 font-medium hover:bg-red-500 transition-colors"
        >
          {isCancelling ? "Cancelling..." : "Cancel"}
        </button>
      ) : (
        <button
          onClick={() => router.replace("/meetings")}
          className="rounded-full bg-slate-700 px-8 py-3 font-medium hover:bg-slate-600 transition-colors"
        >
          Close
        </button>
      )}
    </div>
  );
}