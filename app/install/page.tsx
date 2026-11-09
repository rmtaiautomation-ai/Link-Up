import type { Metadata } from "next";
import Link from "next/link";
import { LogoLockup } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallationGuide } from "@/components/pwa/InstallationGuide";

export const metadata: Metadata = {
  title: { absolute: "Install LinkUp" },
  description: "Add LinkUp to your Android or iPhone home screen.",
};

export default function InstallPage() {
  return (
    <div className="min-h-dvh bg-bg text-text">
      <header className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-4 px-6 py-5">
        <LogoLockup />
        <ThemeToggle />
      </header>
      <main id="main" className="mx-auto flex max-w-3xl flex-col gap-8 px-6 pb-12 pt-4">
        <div className="flex flex-col items-start gap-4">
          <h1 className="text-2xl font-bold">Install LinkUp</h1>
          <p className="text-lg text-muted">
            Add LinkUp to your home screen and open it like an app. Install directly from your browser.
          </p>
          <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-5 text-base font-medium text-text hover:bg-surface">
            Open LinkUp
          </Link>
        </div>

        <InstallationGuide />

        <section aria-labelledby="install-help" className="flex flex-col gap-3 text-base text-muted">
          <h2 id="install-help" className="text-xl font-bold text-text">Already have LinkUp?</h2>
          <p>Sign in with your existing team account. An internet connection is required for the application&apos;s online features.</p>
          <p>If you opened the link inside an email, chat or social app, use that app&apos;s menu to open it in Chrome on Android or Safari on iPhone, then follow the steps above.</p>
          <p>Already installed? Open the LinkUp home-screen or app-launcher icon. This page recognizes installed windows and browser installation confirmations; a regular tab cannot always detect an app installed elsewhere.</p>
          <p>Updates arrive through the existing website. Close and reopen LinkUp to load the latest version when you are ready; an active meeting will not be automatically reloaded.</p>
        </section>
      </main>
    </div>
  );
}
