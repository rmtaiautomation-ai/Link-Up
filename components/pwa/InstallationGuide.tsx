"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { InstallControl } from "./InstallControl";
import { detectInstallPlatform, type InstallPlatform } from "@/lib/pwa/platform";

const subscribe = () => () => {};
const getPlatform = () =>
  detectInstallPlatform(
    navigator.userAgent,
    navigator.platform,
    navigator.maxTouchPoints,
  );
const serverPlatform = (): InstallPlatform => "desktop";

function Instructions({ platform }: { platform: InstallPlatform }) {
  const panel =
    "rounded-[var(--radius-panel)] border border-border bg-surface-raised p-6";
  const list = "mt-4 list-decimal space-y-3 pl-6 text-base";

  if (platform === "ios")
    return (
      <section aria-label="iPhone and iPad installation" className={panel}>
        <h2 className="text-xl font-bold">iPhone / iPad · Safari</h2>
        <ol className={list}>
          <li>
            Open this installation link in <strong>Safari</strong>.
          </li>
          <li>
            Tap <strong>Share</strong> <span aria-hidden="true">↑</span> (the
            square with an upward arrow). Depending on your layout, it may be
            inside Safari&apos;s page or More menu.
          </li>
          <li>
            Choose <strong>Add to Home Screen</strong>. If it is missing, scroll
            to <strong>Edit Actions</strong> to add it.
          </li>
          <li>
            Keep the name <strong>LinkUp</strong>, turn on{" "}
            <strong>Open as Web App</strong> if shown, and tap{" "}
            <strong>Add</strong>.
          </li>
          <li>
            Open the LinkUp icon on your Home Screen and sign in with your
            existing account.
          </li>
        </ol>
      </section>
    );

  if (platform === "android")
    return (
      <section aria-label="Android installation" className={panel}>
        <h2 className="text-xl font-bold">
          Android · Native LinkUp App (Samsung, Infinix, Pixel &amp; all Android)
        </h2>
        <p className="mt-2 text-base text-muted">
          Install the native LinkUp Android app so incoming team and direct calls
          ring continuously — even when LinkUp is closed or your screen is locked.
        </p>
        <div className="mt-5">
          <a
            href="/downloads/LinkUp.apk"
            download="LinkUp.apk"
            className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] bg-accent px-6 py-3 text-base font-bold text-accent-fg shadow-md hover:opacity-95"
          >
            DOWNLOAD LINKUP FOR ANDROID (.APK)
          </a>
        </div>
        <ol className={list}>
          <li>
            Tap <strong>DOWNLOAD LINKUP FOR ANDROID (.APK)</strong> above to
            download <strong>LinkUp.apk</strong>.
          </li>
          <li>
            Open the downloaded <strong>LinkUp.apk</strong> file and tap{" "}
            <strong>Install</strong>.{" "}
            <span className="text-muted">
              (If Android asks permission to install from Chrome or shows a Play
              Protect prompt for private team apps, tap{" "}
              <strong>More details → Install anyway</strong>.)
            </span>
          </li>
          <li>
            Open the <strong>LinkUp</strong> app icon on your phone, sign in,
            and tap <strong>Allow</strong> for <strong>Notifications</strong>{" "}
            and <strong>Microphone</strong>.
          </li>
          <li>
            <strong>Recommended (Samsung / Infinix):</strong> Press and hold the{" "}
            <strong>LinkUp</strong> app icon → <strong>App info → Battery → Unrestricted</strong>{" "}
            so battery saver never blocks incoming calls when the app is closed.
          </li>
        </ol>
      </section>
    );

  return (
    <section aria-label="Desktop installation" className={panel}>
      <h2 className="text-xl font-bold">Computer · Chrome or Edge</h2>
      <ol className={list}>
        <li>Open LinkUp in Chrome or Edge.</li>
        <li>
          Use <strong>INSTALL LINKUP</strong> when offered, or the browser&apos;s
          install icon/menu option.
        </li>
        <li>
          Confirm installation, then open LinkUp from your computer&apos;s
          application launcher.
        </li>
      </ol>
      <p className="mt-4 text-base text-muted">
        Installing on an Android phone? Open this same{" "}
        <strong>/install</strong> link on your phone (or expand{" "}
        <em>Instructions for other devices</em> below) to download{" "}
        <strong>LinkUp.apk</strong> directly.
      </p>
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
      setCopyNotice(
        "Installation link copied. Open Safari and paste it into the address bar.",
      );
    } catch {
      setCopyNotice(`Copy this address into Safari: ${installUrl}`);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {platform === "desktop" && <InstallControl allowPrompt />}
      <Instructions platform={platform} />
      {platform === "ios" && (
        <div className="flex flex-col items-start gap-3 text-base text-muted">
          <p>
            Inside another browser or app? Copy the link, open Safari and paste
            it. A website button cannot reliably switch every browser to Safari.
          </p>
          <Button type="button" variant="secondary" onClick={copyLink}>
            Copy installation link for Safari
          </Button>
          {copyNotice && <p role="status">{copyNotice}</p>}
        </div>
      )}
      <details className="rounded-[var(--radius-panel)] border border-border p-4">
        <summary className="min-h-11 cursor-pointer py-2 text-base font-medium">
          Instructions for other devices
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          {(["android", "ios", "desktop"] as const)
            .filter((other) => other !== platform)
            .map((other) => (
              <Instructions key={other} platform={other} />
            ))}
        </div>
      </details>
    </div>
  );
}
