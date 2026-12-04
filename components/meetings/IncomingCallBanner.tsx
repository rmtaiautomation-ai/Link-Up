"use client";

import { useEffect, useState, useRef, useTransition, useCallback } from "react";
// unused import removed
import { createClient } from "@/lib/supabase/client";
import { answerCall, declineCall, missCall } from "@/lib/meetings/actions";
import type { CallSignal } from "@/lib/meetings/types";
import * as audioLib from "@/lib/audio";
import { openPendingMeetingTab } from "@/lib/meetings/pending-tab";
import { useRouter } from "next/navigation";
import { preloadDailyAudio } from "@/lib/daily/preload";
import {
  acquireCallListenerLock,
  createUnthrottledInterval,
} from "@/lib/meetings/idle-keepalive";

const RING_TIMEOUT_MS = 60_000;

function isMobileBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function getNativeAndroidBridge(): {
  isNativeAndroid?: () => boolean;
  stopRinging?: (callId?: string | null) => void;
} | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { LinkUpNative?: { isNativeAndroid?: () => boolean; stopRinging?: (callId?: string | null) => void } }).LinkUpNative;
  return b?.isNativeAndroid?.() ? b : null;
}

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
  const pageVibratingRef = useRef(false);
  const fallbackCleanupRef = useRef<(() => void) | null>(null);
  const desktopNotificationsRef = useRef<Map<string, Notification>>(new Map());
  const hasCalls = calls.length > 0;
  const topCallerName = calls[0]?.callerName ?? "Someone";
  const previousCallIds = useRef<string[]>([]);

  // Hold a shared Web Lock while mounted so Chrome Memory Saver / Edge Sleeping Tabs
  // do not freeze or discard an idle background LinkUp tab after 1-2+ hours.
  useEffect(() => {
    return acquireCallListenerLock();
  }, []);

  // Flash the browser tab title while a call is ringing so users working in another tab
  // spot the incoming call immediately even if speakers are muted or autoplay is blocked.
  useEffect(() => {
    if (!hasCalls || typeof document === "undefined") return;
    const originalTitle = document.title || "LinkUp";
    let toggle = false;
    const updateTitle = () => {
      toggle = !toggle;
      document.title = toggle
        ? `🔔 INCOMING CALL — ${topCallerName} | LinkUp`
        : `📞 Answer Call — ${topCallerName} | LinkUp`;
    };
    updateTitle();
    const stopTitleFlash = createUnthrottledInterval(updateTitle, 1000);
    return () => {
      stopTitleFlash();
      document.title = originalTitle;
    };
  }, [hasCalls, topCallerName]);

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
      }).catch(() => { });
    }

    // Close any desktop Notifications for completed calls
    for (const id of completed) {
      const existing = desktopNotificationsRef.current.get(id);
      if (existing) {
        try { existing.close(); } catch { /* ignore */ }
        desktopNotificationsRef.current.delete(id);
      }
    }

    // Pop a clickable native Windows/Mac desktop notification when LinkUp is in a hidden tab
    if (
      !isMobileBrowser() &&
      typeof document !== "undefined" &&
      document.visibilityState !== "visible" &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      for (const call of calls) {
        if (desktopNotificationsRef.current.has(call.id)) continue;
        try {
          const notif = new Notification(
            `Incoming LinkUp call from ${call.callerName || "Someone"}`,
            {
              body: "Click to switch to LinkUp and answer.",
              icon: "/icons/icon-192.png",
              tag: `linkup-desktop-call-${call.id}`,
              requireInteraction: true,
            },
          );
          notif.onclick = () => {
            try {
              window.focus();
              notif.close();
            } catch {
              /* ignore */
            }
          };
          desktopNotificationsRef.current.set(call.id, notif);
        } catch {
          /* ignore Notification constructor errors in restricted contexts */
        }
      }
    }
  }, [calls]);

  useEffect(() => {
    const map = desktopNotificationsRef.current;
    return () => {
      map.forEach((notif) => {
        try { notif.close(); } catch { /* ignore */ }
      });
      map.clear();
    };
  }, []);
  useEffect(() => {
    if (hasCalls) preloadDailyAudio();
  }, [hasCalls]);

  const stopFallbackRing = useCallback(() => {
    if (fallbackCleanupRef.current) {
      fallbackCleanupRef.current();
      fallbackCleanupRef.current = null;
    }
    if (pageVibratingRef.current) {
      pageVibratingRef.current = false;
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate(0);
        }
      } catch {
        /* ignore vibration errors */
      }
    }
  }, []);

  const startFallbackRing = useCallback(() => {
    stopFallbackRing();
    const playChime = () => {
      try {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          pageVibratingRef.current = true;
          navigator.vibrate([300, 150, 300]);
        }
      } catch {
        /* ignore */
      }
      const ctx = audioLib.getAudioContext?.();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => { });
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
    fallbackCleanupRef.current = createUnthrottledInterval(playChime, 2200);
  }, [stopFallbackRing]);

  const stopRinging = useCallback(() => {
    stopFallbackRing();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [stopFallbackRing]);

  const startRinging = useCallback(() => {
    // Inside the native Android .apk wrapper (once native FCM push is confirmed active),
    // IncomingCallService plays Marimba natively on Android's ringtone stream.
    const win = typeof window !== "undefined" ? (window as unknown as { __linkupNativePushStatus?: { state?: string } }) : null;
    if (getNativeAndroidBridge() && win?.__linkupNativePushStatus?.state === "registered") {
      return;
    }
    // On mobile browsers (Android/iOS), only play in-page HTML5 Marimba audio when visible
    // so Chrome doesn't spawn a muted background media bar. On desktop/laptop browsers,
    // background tabs can ring out loud cleanly even while the user is in another tab.
    if (isMobileBrowser() && typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    if (audioRef.current && !audioRef.current.paused && !audioRef.current.muted) {
      return;
    }
    stopRinging();
    try {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        pageVibratingRef.current = true;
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
    audioLib.setupAudioUnlock?.();
    const handleUnlockInteraction = () => {
      audioLib.unlockAudioContext?.();
      if (calls.length > 0 && audioRef.current && audioRef.current.paused) {
        audioRef.current.muted = false;
        audioRef.current.play().then(() => stopFallbackRing()).catch(() => { });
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
    const syncVisibilityAudio = () => {
      if (!hasCalls) {
        stopRinging();
        return;
      }
      if (isMobileBrowser() && typeof document !== "undefined" && document.visibilityState !== "visible") {
        stopRinging();
      } else {
        startRinging();
      }
    };

    syncVisibilityAudio();
    document.addEventListener("visibilitychange", syncVisibilityAudio);
    window.addEventListener("focus", syncVisibilityAudio);

    return () => {
      document.removeEventListener("visibilitychange", syncVisibilityAudio);
      window.removeEventListener("focus", syncVisibilityAudio);
      stopRinging();
    };
  }, [hasCalls, startRinging, stopRinging]);

  useEffect(() => {
    const supabase = createClient();
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;
    let channelGeneration = 0;
    let pollInFlight = false;
    let hiddenTickToggle = false;

    // 1. Direct browser-to-Supabase active-call poll (0 Vercel CPU)
    const pollActiveCalls = async () => {
      if (disposed || pollInFlight || typeof (supabase as any).from !== "function") {
        return;
      }
      pollInFlight = true;
      try {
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

        if (!disposed && !error && data) {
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

            const currentRingingIds = activeSignals.map((r: any) => r.id);
            const filtered = updated.filter((c) => currentRingingIds.includes(c.id));
            if (filtered.length !== updated.length) {
              updated = filtered;
              changed = true;
            }

            return changed ? updated : prev;
          });
        }
      } catch {
        /* transient network drop; next worker tick or online event recovers */
      } finally {
        pollInFlight = false;
      }
    };

    // 2. Keep the 1-hour Supabase JWT fresh even when the tab sits idle for hours
    const ensureFreshSession = async () => {
      if (disposed || !(supabase as any).auth?.getSession) return;
      try {
        const { data } = await supabase.auth.getSession();
        const session = data?.session;
        if (!session) return;
        const expiresAtMs = session.expires_at ? session.expires_at * 1000 : 0;
        if (expiresAtMs > 0 && expiresAtMs - Date.now() < 15 * 60_000) {
          const refreshed = await supabase.auth.refreshSession?.();
          const newToken = refreshed?.data?.session?.access_token;
          if (newToken) {
            (supabase as any).realtime?.setAuth?.(newToken);
          }
        } else if (session.access_token) {
          (supabase as any).realtime?.setAuth?.(session.access_token);
        }
      } catch {
        /* ignore transient auth refresh errors */
      }
    };

    const authSub = (supabase as any).auth?.onAuthStateChange?.(
      (_event: string, session: { access_token?: string } | null) => {
        if (session?.access_token) {
          (supabase as any).realtime?.setAuth?.(session.access_token);
        }
      },
    );

    // 3. Auto-healing Realtime Subscription
    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!disposed) {
          subscribeChannel();
          void pollActiveCalls();
        }
      }, 3000);
    };

    const subscribeChannel = () => {
      if (disposed) return;
      if (activeChannel) {
        try {
          supabase.removeChannel(activeChannel);
        } catch {
          /* ignore */
        }
        activeChannel = null;
      }

      const gen = ++channelGeneration;
      const channelName =
        gen === 1 ? `incoming_calls_${viewerId}` : `incoming_calls_${viewerId}_${gen}`;

      const ch = supabase
        .channel(channelName)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "call_signals",
          },
          async (payload) => {
            const row = payload.new as {
              id: string;
              status: string;
              meeting_id: string;
              caller_id: string;
              callee_id: string;
              created_at: string;
              responded_at: string | null;
            };
            if (row.callee_id?.toLowerCase() !== viewerId.toLowerCase()) return;
            if (row.status !== "ringing") return;

            const elapsed = Date.now() - new Date(row.created_at).getTime();
            if (elapsed >= RING_TIMEOUT_MS) return;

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

            if (!disposed) {
              setCalls((prev) => {
                if (prev.some((c) => c.id === newCall.id)) return prev;
                return [...prev, newCall];
              });
            }
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "call_signals",
          },
          (payload) => {
            const row = payload.new as {
              id: string;
              status: string;
              meeting_id: string;
              caller_id: string;
              callee_id: string;
              created_at: string;
              responded_at: string | null;
            };
            if (row.callee_id?.toLowerCase() !== viewerId.toLowerCase()) return;
            if (row.status !== "ringing") {
              setCalls((prev) => prev.filter((c) => c.id !== row.id));
            }
          },
        )
        .subscribe((status?: string) => {
          if (disposed || ch !== activeChannel) return;
          if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            scheduleReconnect();
          }
        });

      activeChannel = ch;
    };

    subscribeChannel();
    void ensureFreshSession();
    void pollActiveCalls();

    // Unthrottled Web Worker poll: 3s while visible, 6s while in a hidden background tab
    const stopPollWorker = createUnthrottledInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        hiddenTickToggle = !hiddenTickToggle;
        if (!hiddenTickToggle) return;
      }
      void pollActiveCalls();
    }, 3000);

    // Unthrottled 10-minute session refresh check so 1-2+ hour idle tabs stay authenticated
    const stopSessionWorker = createUnthrottledInterval(() => {
      void ensureFreshSession();
    }, 10 * 60_000);

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === "LINKUP_INCOMING_CALL") {
        void pollActiveCalls();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void ensureFreshSession();
        void pollActiveCalls();
      }
    };

    const handleOnline = () => {
      void ensureFreshSession();
      subscribeChannel();
      void pollActiveCalls();
    };

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }
    window.addEventListener("focus", handleVisibilityOrFocus);
    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopPollWorker();
      stopSessionWorker();
      authSub?.data?.subscription?.unsubscribe?.();
      if (activeChannel) {
        try {
          supabase.removeChannel(activeChannel);
        } catch {
          /* ignore */
        }
      }
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
      window.removeEventListener("focus", handleVisibilityOrFocus);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [viewerId]);

  if (calls.length === 0) return null;

  const currentCall = calls[0];
  if (!currentCall) return null;

  const handleAnswer = () => {
    if (answering.current || isPending) return;
    answering.current = true;
    setIsAnswering(true);
    setAnswerError(null);
    stopRinging();
    const nativeBridge = getNativeAndroidBridge();
    nativeBridge?.stopRinging?.(currentCall.id);
    const newWindow = nativeBridge ? null : openPendingMeetingTab();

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
    getNativeAndroidBridge()?.stopRinging?.(currentCall.id);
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
