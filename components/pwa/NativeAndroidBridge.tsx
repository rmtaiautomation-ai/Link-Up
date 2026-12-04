"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { answerCall } from "@/lib/meetings/actions";

export type NativePushSyncState = {
  state: "checking" | "registered" | "retrying" | "error";
  error?: string;
};

type LinkUpNativeInterface = {
  isNativeAndroid?: () => boolean;
  getFcmToken?: () => string;
  stopRinging?: (callId?: string | null) => void;
};

type WindowWithNative = Window & {
  LinkUpNative?: LinkUpNativeInterface;
  __linkupNativePushStatus?: NativePushSyncState;
  __linkupForceNativeSync?: () => Promise<boolean>;
};

export function getNativeBridge(): LinkUpNativeInterface | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as WindowWithNative).LinkUpNative;
  if (!bridge || typeof bridge.isNativeAndroid !== "function" || !bridge.isNativeAndroid()) {
    return null;
  }
  return bridge;
}

function publishNativeStatus(next: NativePushSyncState) {
  if (typeof window === "undefined") return;
  (window as WindowWithNative).__linkupNativePushStatus = next;
  window.dispatchEvent(new CustomEvent("linkup:native-push-status", { detail: next }));
}

export function NativeAndroidBridge() {
  const router = useRouter();
  const lastRegisteredTokenRef = useRef<string | null>(null);
  const lastSyncAtRef = useRef<number>(0);
  const answeringCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;

    let disposed = false;
    let inFlight = false;
    publishNativeStatus({ state: "checking" });

    const syncRegistration = async (
      explicitToken?: string | null,
      force = false,
    ): Promise<boolean> => {
      if (disposed || inFlight) return lastRegisteredTokenRef.current !== null;
      const rawToken = explicitToken ?? bridge.getFcmToken?.();
      const token = rawToken?.trim();

      if (!token || token.length < 32) {
        publishNativeStatus({
          state: "retrying",
          error: "Waiting for Firebase device token…",
        });
        return false;
      }

      if (
        !force &&
        token === lastRegisteredTokenRef.current &&
        Date.now() - lastSyncAtRef.current < 5 * 60_000
      ) {
        publishNativeStatus({ state: "registered" });
        return true;
      }

      inFlight = true;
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
          lastSyncAtRef.current = Date.now();
          publishNativeStatus({ state: "registered" });
          return true;
        }
        const payload = (await res.json().catch(() => ({}))) as { error?: string };
        publishNativeStatus({
          state: "retrying",
          error: payload.error || `Registration returned ${res.status}`,
        });
        return false;
      } catch {
        publishNativeStatus({
          state: "retrying",
          error: "Waiting for network connection to sync call alerts…",
        });
        return false;
      } finally {
        inFlight = false;
      }
    };

    (window as WindowWithNative).__linkupForceNativeSync = () =>
      syncRegistration(undefined, true);

    const handleAnswerAction = async (callId: string | null | undefined) => {
      const id = callId?.trim();
      if (!id || answeringCallIdRef.current === id) return;
      answeringCallIdRef.current = id;
      bridge.stopRinging?.(id);

      try {
        if (
          typeof window !== "undefined" &&
          window.location.search.includes("nativeCallAction=")
        ) {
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

    // 1. Immediate sync on startup + automatic 8s retry loop until registered (0 idle calls once registered!)
    void syncRegistration();
    const retryTimer = setInterval(() => {
      if (!lastRegisteredTokenRef.current) {
        void syncRegistration();
      }
    }, 8_000);

    // 2. Check if launched directly from Android Lock-Screen "Answer" button
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("nativeCallAction") === "answer" && params.get("callId")) {
        void handleAnswerAction(params.get("callId"));
      }
    }

    // 3. Re-sync on token rotation, online recovery, or returning to foreground after >5m
    const onTokenEvent = (event: Event) => {
      const token = (event as CustomEvent<string>).detail;
      void syncRegistration(token, true);
    };

    const onCallActionEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: string; callId?: string }>).detail;
      if (detail?.action === "answer" && detail.callId) {
        void handleAnswerAction(detail.callId);
      }
    };

    const onForegroundOrOnline = () => {
      if (document.visibilityState === "visible") {
        void syncRegistration();
      }
    };

    window.addEventListener("linkup:fcm-token", onTokenEvent);
    window.addEventListener("linkup:native-call-action", onCallActionEvent);
    window.addEventListener("online", onForegroundOrOnline);
    document.addEventListener("visibilitychange", onForegroundOrOnline);

    return () => {
      disposed = true;
      clearInterval(retryTimer);
      delete (window as WindowWithNative).__linkupForceNativeSync;
      window.removeEventListener("linkup:fcm-token", onTokenEvent);
      window.removeEventListener("linkup:native-call-action", onCallActionEvent);
      window.removeEventListener("online", onForegroundOrOnline);
      document.removeEventListener("visibilitychange", onForegroundOrOnline);
    };
  }, [router]);

  return null;
}
