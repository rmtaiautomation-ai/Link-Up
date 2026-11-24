"use client";

import { useEffect, useState, useRef, useTransition, useCallback } from "react";
// unused import removed
import { createClient } from "@/lib/supabase/client";
import { answerCall, declineCall, missCall } from "@/lib/meetings/actions";
import type { CallSignal } from "@/lib/meetings/types";
import { setupAudioUnlock, getAudioContext, unlockAudioContext } from "@/lib/audio";
import { openPendingMeetingTab } from "@/lib/meetings/pending-tab";
import { useRouter } from "next/navigation";
import { preloadDailyAudio } from "@/lib/daily/preload";

const RING_TIMEOUT_MS = 60_000;

export function IncomingCallBanner({
  viewerId,
  initialCalls,
}: {
  viewerId: string;
  initialCalls: CallSignal[];
}) {
  const router = useRouter();
  const [calls, setCalls] = useState<CallSignal[]>(() =>
    initialCalls.filter(
      (c) => Date.now() - new Date(c.createdAt).getTime() < RING_TIMEOUT_MS
    )
  );
  const [isPending, startTransition] = useTransition();
  const answering = useRef(false);
  const [isAnswering, setIsAnswering] = useState(false);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioPrimedRef = useRef(false);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasCalls = calls.length > 0;
  const previousCallIds = useRef<string[]>([]);
  useEffect(() => {
    const active = calls.map(call => call.id);
    const completed = previousCallIds.current.filter(id => !active.includes(id));
    previousCallIds.current = active;
    if (completed.length && "serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration("/").then(async registration => {
        for (const id of completed) {
          const alerts = await registration?.getNotifications({ tag: `linkup-call-${id}` });
          alerts?.forEach(alert => alert.close());
        }
      }).catch(() => {});
    }
  }, [calls]);
  useEffect(() => {
    if (hasCalls) preloadDailyAudio();
  }, [hasCalls]);

  const stopFallbackRing = useCallback(() => {
    if (fallbackIntervalRef.current) {
      clearInterval(fallbackIntervalRef.current);
      fallbackIntervalRef.current = null;
    }
    try {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(0);
      }
    } catch {
      /* ignore vibration errors */
    }
  }, []);

  const startFallbackRing = useCallback(() => {
    stopFallbackRing();
    const playChime = () => {
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate([300, 150, 300]);
        }
      } catch {
        /* ignore */
      }
      const ctx = getAudioContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      if (ctx.state !== "running") return;

      try {
        // Marimba-style warm triad arpeggio fallback via unlocked Web Audio API
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = ctx.currentTime + idx * 0.14;
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.36);
        });
      } catch {
        /* ignore */
      }
    };

    playChime();
    fallbackIntervalRef.current = setInterval(playChime, 2200);
  }, [stopFallbackRing]);

  const stopRinging = useCallback(() => {
    stopFallbackRing();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [stopFallbackRing]);

  const startRinging = useCallback(() => {
    stopRinging();
    try {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([300, 150, 300]);
      }
    } catch {
      /* ignore */
    }
    try {
      if (!audioRef.current) {
        audioRef.current = new Audio("/sounds/marimba-ringtone.wav");
        audioRef.current.loop = true;
        audioRef.current.volume = 0.8;
      }
      audioRef.current.muted = false;
      audioRef.current.currentTime = 0;
      const playPromise = audioRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          console.warn("Incoming call marimba audio blocked; using Web Audio fallback:", err);
          startFallbackRing();
        });
      }
    } catch (err) {
      console.error("Audio error:", err);
      startFallbackRing();
    }
  }, [stopRinging, startFallbackRing]);

  // Auto-dismiss and mark missed when ring timeout (35s) expires
  useEffect(() => {
    if (calls.length === 0) return;

    const timers = calls.map((call) => {
      const elapsed = Date.now() - new Date(call.createdAt).getTime();
      const remaining = Math.max(0, RING_TIMEOUT_MS - elapsed);

      const handleExpire = () => {
        setCalls((prev) => prev.filter((c) => c.id !== call.id));
        missCall(call.id);
      };

      if (remaining <= 0) {
        handleExpire();
        return null;
      }

      return setTimeout(handleExpire, remaining);
    });

    return () => {
      timers.forEach((t) => t && clearTimeout(t));
    };
  }, [calls]);

  useEffect(() => {
    setupAudioUnlock();
    const handleUnlockInteraction = () => {
      unlockAudioContext();
      // Pre-prime the HTML5 Audio element on the user's first tap so Samsung/Android Chrome
      // allows playing /sounds/marimba-ringtone.wav later when an incoming call arrives.
      if (!audioPrimedRef.current && calls.length === 0) {
        try {
          if (!audioRef.current) {
            audioRef.current = new Audio("/sounds/marimba-ringtone.wav");
            audioRef.current.loop = true;
            audioRef.current.volume = 0.8;
          }
          audioRef.current.muted = true;
          const p = audioRef.current.play();
          if (p !== undefined) {
            p.then(() => {
              if (calls.length === 0 && audioRef.current) {
                audioRef.current.pause();
                audioRef.current.currentTime = 0;
                audioRef.current.muted = false;
              }
              audioPrimedRef.current = true;
            }).catch(() => {});
          }
        } catch {
          /* ignore */
        }
      }
      if (calls.length > 0 && audioRef.current && audioRef.current.paused) {
        audioRef.current.muted = false;
        audioRef.current.play().then(() => stopFallbackRing()).catch(() => {});
      }
    };
    window.addEventListener("click", handleUnlockInteraction);
    window.addEventListener("keydown", handleUnlockInteraction);
    window.addEventListener("touchstart", handleUnlockInteraction);
    return () => {
      window.removeEventListener("click", handleUnlockInteraction);
      window.removeEventListener("keydown", handleUnlockInteraction);
      window.removeEventListener("touchstart", handleUnlockInteraction);
    };
  }, [calls, stopFallbackRing]);

  useEffect(() => {
    if (calls.length > 0) {
      startRinging();
      try {
        if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
          if (typeof MediaMetadata !== "undefined") {
            navigator.mediaSession.metadata = new MediaMetadata({
              title: "Incoming LinkUp Call",
              artist: calls[0]?.callerName ?? "LinkUp",
            });
          }
          navigator.mediaSession.playbackState = "playing";
        }
      } catch {
        /* ignore MediaSession errors */
      }
    } else {
      stopRinging();
      try {
        if (typeof navigator !== "undefined" && "mediaSession" in navigator) {
          navigator.mediaSession.playbackState = "none";
        }
      } catch {
        /* ignore MediaSession errors */
      }
    }
    return stopRinging;
  }, [calls, startRinging, stopRinging]);

  useEffect(() => {
    const supabase = createClient();
    
    // 1. Realtime Subscription (Instant)
    const channel = supabase
      .channel(`incoming_calls_${viewerId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "call_signals",
        },
        async (payload) => {
          const row = payload.new as { id: string; status: string; meeting_id: string; caller_id: string; callee_id: string; created_at: string; responded_at: string | null; };
          if (row.callee_id?.toLowerCase() !== viewerId.toLowerCase()) return;
          if (row.status !== "ringing") return;

          // Don't ring if already past ring timeout
          const elapsed = Date.now() - new Date(row.created_at).getTime();
          if (elapsed >= RING_TIMEOUT_MS) return;

          // Verify meeting is still active and not ended
          const { data: meetingData } = await supabase
            .from("meetings")
            .select("status, ended_at")
            .eq("id", row.meeting_id)
            .single();

          if (
            meetingData?.status === "ended" ||
            Boolean(meetingData?.ended_at) ||
            meetingData?.status === "cancelled" ||
            meetingData?.status === "declined" ||
            meetingData?.status === "missed"
          ) {
            return;
          }
          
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
          
          setCalls((prev) => {
            if (prev.some((c) => c.id === newCall.id)) return prev;
            return [...prev, newCall];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "call_signals",
        },
        (payload) => {
          const row = payload.new as { id: string; status: string; meeting_id: string; caller_id: string; callee_id: string; created_at: string; responded_at: string | null; };
          if (row.callee_id?.toLowerCase() !== viewerId.toLowerCase()) return;
          if (row.status !== "ringing") {
            setCalls((prev) => prev.filter((c) => c.id !== row.id));
          }
        }
      )
      .subscribe((status) => {
        console.log("IncomingCallBanner realtime status:", status);
      });

    // 2. Polling Fallback & Service Worker Background Tab Wakeup
    const pollActiveCalls = async () => {
      const cutoff = new Date(Date.now() - RING_TIMEOUT_MS).toISOString();
      const { data, error } = await supabase
        .from("call_signals")
        .select(`
          id, meeting_id, caller_id, callee_id, status, created_at, responded_at,
          caller:profiles!caller_id(full_name, avatar_url),
          meeting:meetings!meeting_id(status, ended_at)
        `)
        .eq("callee_id", viewerId)
        .eq("status", "ringing")
        .gte("created_at", cutoff);

      if (!error && data) {
        // Filter out calls whose meeting has ended
        const activeSignals = data.filter((row: any) => {
          const m = Array.isArray(row.meeting) ? row.meeting[0] : row.meeting;
          return (
            m?.status !== "ended" &&
            !m?.ended_at &&
            m?.status !== "cancelled" &&
            m?.status !== "declined" &&
            m?.status !== "missed"
          );
        });

        setCalls((prev) => {
          let updated = [...prev];
          let changed = false;
          
          // Add missing ringing calls
          for (const row of activeSignals) {
            if (!updated.some((c) => c.id === row.id)) {
              const caller = Array.isArray(row.caller) ? row.caller[0] : row.caller;
              updated.push({
                id: row.id,
                meetingId: row.meeting_id,
                callerId: row.caller_id,
                calleeId: row.callee_id,
                status: row.status,
                createdAt: row.created_at,
                respondedAt: row.responded_at,
                callerName: (caller as { full_name?: string })?.full_name ?? "Someone",
                callerAvatarUrl: (caller as { avatar_url?: string })?.avatar_url ?? null,
                calleeName: null,
              });
              changed = true;
            }
          }
          
          // Remove outdated calls that are no longer ringing/active in the DB
          const currentRingingIds = activeSignals.map((r: any) => r.id);
          const filtered = updated.filter((c) => currentRingingIds.includes(c.id));
          if (filtered.length !== updated.length) {
            updated = filtered;
            changed = true;
          }
          
          return changed ? updated : prev;
        });
      }
    };

    const pollInterval = setInterval(pollActiveCalls, 3000);

    // Wake up immediately when public/sw.js broadcasts LINKUP_INCOMING_CALL to background tabs
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "LINKUP_INCOMING_CALL") {
        void pollActiveCalls();
        startRinging();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void pollActiveCalls();
      }
    };

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      supabase.removeChannel(channel);
      clearInterval(pollInterval);
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [viewerId, startRinging]);

  if (calls.length === 0) return null;

  const currentCall = calls[0];
  if (!currentCall) return null;

  const handleAnswer = () => {
    if (answering.current || isPending) return;
    answering.current = true;
    setIsAnswering(true);
    setAnswerError(null);
    stopRinging();
    const newWindow = openPendingMeetingTab();

    startTransition(async () => {
      try {
        const res = await answerCall(currentCall.id);
        if (res.ok) {
          setCalls((prev) => prev.filter((c) => c.id !== currentCall.id));
          const url = `/meetings/${currentCall.meetingId}`;
          if (newWindow && !newWindow.closed) newWindow.location.href = url;
          else router.push(`/meetings/${currentCall.meetingId}`);
        } else {
          if (newWindow) newWindow.close();
          setAnswerError(res.error || "Could not answer this call. Please try again.");
        }
      } catch {
        if (newWindow) newWindow.close();
        setAnswerError("Could not answer this call. Check your connection and try again.");
      } finally {
        answering.current = false;
        setIsAnswering(false);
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
      
      {answerError && <p role="alert" className="text-sm text-red-300">{answerError}</p>}
      <div className="flex gap-2 mt-2">
        <button
          onClick={handleDecline}
          disabled={isPending || isAnswering}
          className="flex-1 rounded-lg bg-slate-800 px-4 py-2.5 font-medium text-white hover:bg-red-600 transition-colors disabled:opacity-50"
        >
          Decline
        </button>
        <button
          onClick={handleAnswer}
          disabled={isPending || isAnswering}
          className="flex-1 rounded-lg bg-green-600 px-4 py-2.5 font-bold text-white hover:bg-green-500 shadow-md shadow-green-900/20 transition-all active:scale-95 disabled:opacity-50"
        >
          {isAnswering ? "Answering…" : "Answer"}
        </button>
      </div>
    </div>
  );
}
