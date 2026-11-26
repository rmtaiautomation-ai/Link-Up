"use client";
import { useEffect, useState } from "react";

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
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(true);
  const [key, setKey] = useState<string | null>(null);
  const [message, setMessage] = useState("Checking this device…");
  useEffect(() => {
    let disposed = false;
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
