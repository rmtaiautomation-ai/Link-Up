"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { answerCall } from "@/lib/meetings/actions";

type LinkUpNativeInterface = {
  isNativeAndroid?: () => boolean;
  getFcmToken?: () => string;
  stopRinging?: (callId?: string | null) => void;
};

function getNativeBridge(): LinkUpNativeInterface | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { LinkUpNative?: LinkUpNativeInterface }).LinkUpNative;
  if (!bridge || typeof bridge.isNativeAndroid !== "function" || !bridge.isNativeAndroid()) {
    return null;
  }
  return bridge;
}

export function NativeAndroidBridge() {
  const router = useRouter();
  const lastRegisteredTokenRef = useRef<string | null>(null);
  const answeringCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;

    const registerToken = async (rawToken: string | null | undefined) => {
      const token = rawToken?.trim();
      if (!token || token.length < 32 || token === lastRegisteredTokenRef.current) {
        return;
      }
      try {
        const res = await fetch("/api/call-push/native", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "register",
            fcmToken: token,
            platform: "android",
          }),
        });
        if (res.ok) {
          lastRegisteredTokenRef.current = token;
        }
      } catch {
        /* retry on next navigation or token event */
      }
    };

    const handleAnswerAction = async (callId: string | null | undefined) => {
      const id = callId?.trim();
      if (!id || answeringCallIdRef.current === id) return;
      answeringCallIdRef.current = id;
      bridge.stopRinging?.(id);

      try {
        // Clean query params from address bar if cold-started from lock screen
        if (typeof window !== "undefined" && window.location.search.includes("nativeCallAction=")) {
          const url = new URL(window.location.href);
          url.searchParams.delete("nativeCallAction");
          url.searchParams.delete("callId");
          window.history.replaceState({}, "", url.pathname + url.search);
        }

        const res = await answerCall(id);
        if (res.ok && res.data?.meetingId) {
          router.push(`/meetings/${res.data.meetingId}`);
        }
      } catch {
        /* fallback: IncomingCallBanner remains available if still ringing */
      } finally {
        answeringCallIdRef.current = null;
      }
    };

    // 1. Register initial FCM token from Android SharedPreferences
    try {
      const initialToken = bridge.getFcmToken?.();
      if (initialToken) {
        void registerToken(initialToken);
      }
    } catch {
      /* ignore */
    }

    // 2. Check if launched directly from Android Lock-Screen "Answer" button
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("nativeCallAction") === "answer" && params.get("callId")) {
        void handleAnswerAction(params.get("callId"));
      }
    }

    // 3. Listen for live FCM token refreshes & lock-screen Answer events while app is open
    const onTokenEvent = (event: Event) => {
      const token = (event as CustomEvent<string>).detail;
      void registerToken(token);
    };

    const onCallActionEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: string; callId?: string }>).detail;
      if (detail?.action === "answer" && detail.callId) {
        void handleAnswerAction(detail.callId);
      }
    };

    window.addEventListener("linkup:fcm-token", onTokenEvent);
    window.addEventListener("linkup:native-call-action", onCallActionEvent);

    return () => {
      window.removeEventListener("linkup:fcm-token", onTokenEvent);
      window.removeEventListener("linkup:native-call-action", onCallActionEvent);
    };
  }, [router]);

  return null;
}
