"use client";

import { useEffect, useState } from "react";
import { unlockAudioContext } from "@/lib/audio";

const DISMISS_STORAGE_KEY = "linkup_desktop_call_alerts_dismissed";

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (key.length % 4)) % 4),
  );
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function callPushApi(body?: unknown) {
  const response = await fetch("/api/call-push", {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error ?? "Could not update call alerts.");
  }
  return result;
}

async function workerSupportsCalls(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 1500);
    channel.port1.onmessage = (event) => finish(event.data?.version === 1);
    worker.postMessage({ type: "LINKUP_PUSH_VERSION" }, [channel.port2]);
  });
}

export function DesktopCallAlertPrompt() {
  const [visible, setVisible] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;

    async function checkDesktopAlertState() {
      if (typeof window === "undefined" || typeof navigator === "undefined") return;

      // Only prompt on desktop/laptop browsers (mobile uses /install & Settings)
      const isMobile =
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (isMobile) return;

      try {
        if (window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1") return;
      } catch {
        /* ignore storage access issues */
      }

      if (
        !window.isSecureContext ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window) ||
        Notification.permission === "denied"
      ) {
        return;
      }

      try {
        const config = await callPushApi();
        if (disposed || !config?.available || typeof config.publicKey !== "string") {
          return;
        }

        const registration = await navigator.serviceWorker.getRegistration("/");
        const sub = await registration?.pushManager.getSubscription();
        if (sub) {
          const expectedKey = keyBytes(config.publicKey);
          const keyMatches =
            !sub.options.applicationServerKey ||
            equalBytes(new Uint8Array(sub.options.applicationServerKey), expectedKey);
          if (keyMatches) {
            const status = await callPushApi({
              action: "status",
              endpoint: sub.endpoint,
            });
            if (status?.enabled) return;
          }
        }

        if (!disposed) {
          setPublicKey(config.publicKey);
          setVisible(true);
        }
      } catch {
        /* non-blocking: skip prompt if check fails */
      }
    }

    void checkDesktopAlertState();
    return () => {
      disposed = true;
    };
  }, []);

  if (!visible || !publicKey) return null;

  const handleEnable = async () => {
    setBusy(true);
    setError(null);
    unlockAudioContext();

    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setVisible(false);
        return;
      }

      let registration = await navigator.serviceWorker.getRegistration("/");
      if (!registration) {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      }
      const worker = registration.active ?? registration.installing ?? registration.waiting;
      if (registration.active && !(await workerSupportsCalls(registration.active))) {
        throw new Error("Please refresh LinkUp once and click Enable Alerts again.");
      }
      if (!worker) {
        throw new Error("Call worker is still starting. Refresh the page and try again.");
      }

      let sub = await registration.pushManager.getSubscription();
      const applicationServerKey = keyBytes(publicKey);
      if (
        sub?.options.applicationServerKey &&
        !equalBytes(new Uint8Array(sub.options.applicationServerKey), applicationServerKey)
      ) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });

      await callPushApi({ action: "register", subscription: sub.toJSON() });
      setVisible(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not enable desktop call alerts. You can enable them in Settings.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label="Desktop call alerts"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-500/30 bg-slate-900/95 px-4 py-2 text-sm text-slate-100"
    >
      <div className="flex flex-col gap-0.5">
        <p>
          <strong className="font-semibold text-white">Enable desktop call alerts:</strong>{" "}
          Make sure LinkUp rings and pops up on your screen even after hours idle in another tab.
        </p>
        {error && <p className="text-xs text-amber-300">{error}</p>}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleEnable()}
          className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
        >
          {busy ? "Enabling…" : "Enable Alerts"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleDismiss}
          className="rounded-lg px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          Not now
        </button>
      </div>
    </div>
  );
}
