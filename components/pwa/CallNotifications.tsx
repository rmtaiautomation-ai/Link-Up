"use client";
import { useEffect, useState } from "react";
import type { NativePushSyncState } from "./NativeAndroidBridge";

async function api(body?: unknown) {
  const response = await fetch("/api/call-push", { cache: "no-store", ...(body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : {}) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not update notifications.");
  return result;
}
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - key.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function supportsCalls(worker: ServiceWorker): Promise<boolean> {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = (supported: boolean) => { clearTimeout(timer); channel.port1.close(); resolve(supported); };
    const timer = setTimeout(() => finish(false), 1500);
    channel.port1.onmessage = event => finish(event.data?.version === 1);
    worker.postMessage({ type: "LINKUP_PUSH_VERSION" }, [channel.port2]);
  });
}

export function CallNotifications() {
  const [isNativeApk, setIsNativeApk] = useState(false);
  const [nativeState, setNativeState] = useState<NativePushSyncState>({ state: "checking" });
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState("Checking this device…");
  useEffect(() => {
    let disposed = false;

    const win = window as Window & {
      LinkUpNative?: { isNativeAndroid?: () => boolean };
      __linkupNativePushStatus?: NativePushSyncState;
    };
    if (win.LinkUpNative?.isNativeAndroid?.() === true) {
      setIsNativeApk(true);
      if (win.__linkupNativePushStatus) {
        setNativeState(win.__linkupNativePushStatus);
      }
      setBusy(false);
      const onNativeStatus = (event: Event) => {
        if (!disposed) {
          setNativeState((event as CustomEvent<NativePushSyncState>).detail);
        }
      };
      window.addEventListener("linkup:native-push-status", onNativeStatus);
      return () => {
        disposed = true;
        window.removeEventListener("linkup:native-push-status", onNativeStatus);
      };
    }

    async function check() {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone = matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      if (ios && !standalone) {
        if (!disposed) { setMessage("On iPhone or iPad, add LinkUp to your Home Screen first, then open it from its icon to enable call notifications."); setBusy(false); }
        return;
      }
      if (!isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (!disposed) { setMessage("Call notifications are not supported here. Try Chrome on Android or the installed LinkUp app on iPhone."); setBusy(false); }
        return;
      }
      try {
        const config = await api();
        const registration = await navigator.serviceWorker.getRegistration("/");
        const sub = await registration?.pushManager.getSubscription();
        const status = sub ? await api({ action: "status", endpoint: sub.endpoint }) : { enabled: false };
        if (disposed) return;
        setSupported(true); setKey(config.publicKey); setEnabled(status.enabled);
        setMessage(status.enabled ? "Incoming-call notifications are enabled for this device and signed-in session."
          : !config.available ? "Call notifications are awaiting server setup."
          : Notification.permission === "denied" ? "Notifications are blocked. Allow them in your browser or phone settings, then return here."
          : "Enable an incoming-call alert when LinkUp is closed or your phone is locked.");
      } catch { if (!disposed) setMessage("Could not check call notifications. Check your connection and try again."); }
      finally { if (!disposed) setBusy(false); }
    }
    void check(); return () => { disposed = true; };
  }, []);

  async function enable() {
    setBusy(true);
    try {
      // Request synchronously from the tap: iOS requires direct user activation.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notifications were not allowed. You can enable them later in your phone or browser settings.");
      const registration = await navigator.serviceWorker.getRegistration("/");
      if (!registration?.active || !key) throw new Error("LinkUp is updating. Close and reopen LinkUp, then try again.");
      // Do not register against the earlier installation-only worker.
      if (!await supportsCalls(registration.active)) throw new Error("Close all LinkUp tabs and reopen LinkUp to finish its notification update.");
      let sub = await registration.pushManager.getSubscription();
      const applicationServerKey = keyBytes(key);
      if (sub?.options.applicationServerKey && !equalBytes(new Uint8Array(sub.options.applicationServerKey), applicationServerKey)) {
        await sub.unsubscribe(); sub = null;
      }
      sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
      await api({ action: "register", subscription: sub.toJSON() });
      setEnabled(true); setMessage("Call notifications are enabled. Your phone controls sound, vibration and Do Not Disturb.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not enable call notifications."); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const sub = await registration?.pushManager.getSubscription();
      // Unsubscribe locally as well, including a subscription left by another account.
      if (sub) {
        const results = await Promise.allSettled([api({ action: "disable", endpoint: sub.endpoint }), sub.unsubscribe()]);
        if (results.some(result => result.status === "rejected") || results[1]?.status === "fulfilled" && results[1].value !== true)
          throw new Error("Could not fully disable notifications.");
      }
      const notifications = await registration?.getNotifications();
      notifications?.filter(n => n.tag.startsWith("linkup-call-")).forEach(n => n.close());
      setEnabled(false);
      setMessage(key ? "Call notifications are disabled on this device." : "Call notifications are awaiting server setup.");
    } catch { setMessage("Could not fully disable notifications. Check your connection and try again; you can also block them in phone settings."); }
    finally { setBusy(false); }
  }
  if (isNativeApk) {
    const isActive = nativeState.state === "registered";
    const handleManualSync = async () => {
      setBusy(true);
      try {
        const win = window as Window & { __linkupForceNativeSync?: () => Promise<boolean> };
        await win.__linkupForceNativeSync?.();
      } finally {
        setBusy(false);
      }
    };
    return (
      <section
        aria-labelledby="call-notification-heading"
        className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="call-notification-heading" className="text-lg font-semibold">
            Incoming-call notifications (Android App)
          </h2>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${
              isActive
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
            }`}
          >
            {isActive ? "Android Native Ringing: Enabled" : "Syncing This Phone…"}
          </span>
        </div>
        <p role="status" className="text-base">
          {isActive
            ? "Android Native Call Ringing is active on this phone. Calls will ring continuously even when LinkUp is closed or your screen is locked."
            : nativeState.error || "Syncing this phone with LinkUp call notifications…"}
        </p>
        <p className="text-sm text-muted">
          <strong>Samsung / Android Battery Tip:</strong> Long-press the LinkUp app icon →{" "}
          <strong>App info → Battery → Unrestricted</strong> (and turn{" "}
          <strong>Background usage limits</strong> OFF) so your phone never puts LinkUp to sleep.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleManualSync()}
            className="min-h-12 rounded-[var(--radius-control)] bg-accent px-5 font-semibold text-accent-fg disabled:opacity-50"
          >
            {busy ? "Syncing…" : isActive ? "Re-sync This Phone" : "Sync This Phone Now"}
          </button>
        </div>
      </section>
    );
  }

  return <section aria-labelledby="call-notification-heading" className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5">
    <h2 id="call-notification-heading" className="text-lg font-semibold">Incoming-call notifications</h2>
    <p role="status" className="text-base">{message}</p>
    <p className="text-base text-muted">Tap an alert to open LinkUp and answer while the call is still ringing. This uses your phone’s notification sound; it does not continuously ring like a native phone call.</p>
    <div className="flex flex-wrap gap-3">
      {supported && key && !enabled && <button type="button" disabled={busy} onClick={() => void enable()} className="min-h-12 rounded-[var(--radius-control)] bg-accent px-5 font-semibold text-accent-fg disabled:opacity-50">Enable call notifications</button>}
      {supported && <button type="button" disabled={busy} onClick={() => void disable()} className="min-h-12 rounded-[var(--radius-control)] border border-border-strong px-5 font-medium disabled:opacity-50">Disable on this device</button>}
      <a href="/install" className="inline-flex min-h-12 items-center px-2 text-accent underline">Installation instructions</a>
    </div>
  </section>;
}
function equalBytes(a: Uint8Array, b: Uint8Array) { return a.length === b.length && a.every((v, i) => v === b[i]); }
