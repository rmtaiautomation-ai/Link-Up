"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { InstallControl } from "./InstallControl";
import { detectInstallPlatform, type InstallPlatform } from "@/lib/pwa/platform";

const subscribe = () => () => {};
const getPlatform = () => detectInstallPlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
const serverPlatform = (): InstallPlatform => "desktop";

function Instructions({ platform }: { platform: InstallPlatform }) {
  const panel = "rounded-[var(--radius-panel)] border border-border bg-surface-raised p-6";
  const list = "mt-4 list-decimal space-y-3 pl-6 text-base";
  if (platform === "ios") return (
    <section aria-label="iPhone and iPad installation" className={panel}>
      <h2 className="text-xl font-bold">iPhone / iPad · Safari</h2>
      <ol className={list}>
        <li>Open this installation link in <strong>Safari</strong>.</li>
        <li>Tap <strong>Share</strong> <span aria-hidden="true">↑</span> (the square with an upward arrow). Depending on your layout, it may be inside Safari&apos;s page or More menu.</li>
        <li>Choose <strong>Add to Home Screen</strong>. If it is missing, scroll to <strong>Edit Actions</strong> to add it.</li>
        <li>Keep the name <strong>LinkUp</strong>, turn on <strong>Open as Web App</strong> if shown, and tap <strong>Add</strong>.</li>
        <li>Open the LinkUp icon on your Home Screen and sign in with your existing account.</li>
      </ol>
    </section>
  );
  if (platform === "android") return (
    <section aria-label="Android installation" className={panel}>
      <h2 className="text-xl font-bold">Android · Google Chrome</h2>
      <ol className={list}>
        <li>Open this link in <strong>Google Chrome</strong>.</li>
        <li>Tap <strong>INSTALL LINKUP</strong> above when available, then confirm the browser&apos;s installation prompt.</li>
        <li>If no button appears, open Chrome&apos;s <strong>three-dot menu → Install and create shortcut → Install</strong>. Other versions may say <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
        <li>Follow the on-screen confirmation, then open the <strong>LinkUp</strong> icon on your home screen or app launcher and sign in.</li>
      </ol>
    </section>
  );
  return (
    <section aria-label="Desktop installation" className={panel}>
      <h2 className="text-xl font-bold">Computer · Chrome or Edge</h2>
      <ol className={list}>
        <li>Open LinkUp in Chrome or Edge.</li>
        <li>Use <strong>INSTALL LINKUP</strong> when offered, or the browser&apos;s install icon/menu option.</li>
        <li>Confirm installation, then open LinkUp from your computer&apos;s application launcher.</li>
      </ol>
      <p className="mt-4 text-base text-muted">Installing on a phone? Open this same link on that phone. The instructions will adapt to your device.</p>
    </section>
  );
}

export function InstallationGuide() {
  const platform = useSyncExternalStore(subscribe, getPlatform, serverPlatform);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);

  async function copyLink() {
    const installUrl =
      typeof window !== "undefined" && window.location?.origin
        ? `${window.location.origin}/install`
        : "/install";
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopyNotice("Installation link copied. Open Safari and paste it into the address bar.");
    } catch {
      setCopyNotice(`Copy this address into Safari: ${installUrl}`);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <InstallControl allowPrompt={platform !== "ios"} />
      <Instructions platform={platform} />
      {platform === "ios" && (
        <div className="flex flex-col items-start gap-3 text-base text-muted">
          <p>Inside another browser or app? Copy the link, open Safari and paste it. A website button cannot reliably switch every browser to Safari.</p>
          <Button type="button" variant="secondary" onClick={copyLink}>Copy installation link for Safari</Button>
          {copyNotice && <p role="status">{copyNotice}</p>}
        </div>
      )}
      <details className="rounded-[var(--radius-panel)] border border-border p-4">
        <summary className="min-h-11 cursor-pointer py-2 text-base font-medium">Instructions for other devices</summary>
        <div className="mt-4 flex flex-col gap-4">
          {(["android", "ios", "desktop"] as const).filter(other => other !== platform).map(other => <Instructions key={other} platform={other} />)}
        </div>
      </details>
    </div>
  );
}
