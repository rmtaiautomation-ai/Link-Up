"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";

type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function subscribeStandalone(onChange: () => void) {
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function InstallControl() {
  const standalone = useSyncExternalStore(subscribeStandalone, isStandalone, () => false);
  const [deferredPrompt, setDeferredPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [prompting, setPrompting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    function capturePrompt(event: Event) {
      if (isStandalone()) return;
      event.preventDefault();
      setDeferredPrompt(event as InstallPromptEvent);
      setNotice(null);
    }
    function onInstalled() {
      setInstalled(true);
      setDeferredPrompt(null);
      setNotice(null);
    }
    window.addEventListener("beforeinstallprompt", capturePrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", capturePrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!deferredPrompt || inFlight.current) return;
    inFlight.current = true;
    setPrompting(true);
    // A native event can only be used once, including after dismissal.
    setDeferredPrompt(null);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setNotice(choice.outcome === "accepted"
        ? "Installation requested. Follow your browser's confirmation to finish."
        : "You can install later using the steps below.");
    } catch {
      setNotice("Use the installation steps below to continue in your browser.");
    } finally {
      inFlight.current = false;
      setPrompting(false);
    }
  }

  if (standalone || installed) {
    return <p role="status" className="text-base text-muted">{standalone
      ? "You're using Robots Helper as an installed app."
      : "Robots Helper is installed. Open it from your home screen or app launcher."}</p>;
  }

  return (
    <div className="flex flex-col items-start gap-3">
      {(deferredPrompt || prompting) && (
        <Button type="button" onClick={install} disabled={prompting}>
          {prompting ? "Opening installation…" : "Install Robots Helper"}
        </Button>
      )}
      <p role="status" className="text-base text-muted">
        {notice ?? "If your browser offers installation, an Install Robots Helper button will appear here. You can also use the steps below."}
      </p>
    </div>
  );
}
