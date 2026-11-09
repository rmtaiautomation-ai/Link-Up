"use client";

import { useEffect } from "react";

export function PwaWorkerRegistration() {
  useEffect(() => {
    if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let lastCheck = Date.now();
    function checkForUpdate() {
      if (document.visibilityState === "visible" && Date.now() - lastCheck >= 60 * 60 * 1000) {
        lastCheck = Date.now();
        void registration?.update().catch(() => {});
      }
    }
    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(value => {
        if (disposed) return;
        registration = value;
        document.addEventListener("visibilitychange", checkForUpdate);
      })
      .catch(() => { console.warn("LinkUp offline fallback is unavailable in this browser session."); });
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);
  return null;
}
