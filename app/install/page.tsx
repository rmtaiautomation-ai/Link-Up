import type { Metadata } from "next";
import Link from "next/link";
import { LogoLockup } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallControl } from "@/components/pwa/InstallControl";

export const metadata: Metadata = {
  title: "Install Robots Helper",
  description: "Add Robots Helper to your Android or iPhone home screen.",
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
          <h1 className="text-2xl font-bold">Install Robots Helper</h1>
          <p className="text-lg text-muted">
            Add Robots Helper to your home screen and open it like an app. Install directly from your browser.
          </p>
          <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] border border-border-strong bg-surface-raised px-5 text-base font-medium text-text hover:bg-surface">
            Open Robots Helper
          </Link>
          <InstallControl />
        </div>

        <section aria-labelledby="android-install" className="rounded-[var(--radius-panel)] border border-border bg-surface-raised p-6">
          <h2 id="android-install" className="text-xl font-bold">Android · Google Chrome</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-6 text-base">
            <li>Open this page or robots-helper-two.vercel.app in Google Chrome.</li>
            <li>Tap <strong>Install Robots Helper</strong> above if it appears. Otherwise, open Chrome&apos;s three-dot menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Follow the installation confirmation. Menu labels may vary by Chrome version.</li>
            <li>Tap the Robots Helper icon on your home screen or in your app launcher to open the app.</li>
          </ol>
        </section>

        <section aria-labelledby="iphone-install" className="rounded-[var(--radius-panel)] border border-border bg-surface-raised p-6">
          <h2 id="iphone-install" className="text-xl font-bold">iPhone · Safari</h2>
          <ol className="mt-4 list-decimal space-y-3 pl-6 text-base">
            <li>Open this page or robots-helper-two.vercel.app in Safari.</li>
            <li>Tap <strong>Share</strong>. Depending on your Safari layout, it may be inside the page or More menu.</li>
            <li>Choose <strong>Add to Home Screen</strong>. If it is missing, scroll to <strong>Edit Actions</strong> to add it.</li>
            <li>Keep the name Robots Helper, turn on <strong>Open as Web App</strong> if shown, and tap <strong>Add</strong>.</li>
            <li>Tap the Robots Helper icon on your home screen to open the app.</li>
          </ol>
        </section>

        <section aria-labelledby="install-help" className="flex flex-col gap-3 text-base text-muted">
          <h2 id="install-help" className="text-xl font-bold text-text">Using the app</h2>
          <p>Sign in with your existing team account. An internet connection is required for the application&apos;s online features.</p>
          <p>If you opened the link inside an email, chat or social app, use that app&apos;s menu to open it in Chrome on Android or Safari on iPhone, then follow the steps above.</p>
          <p>If the app is already installed, open its home-screen or launcher icon. Your browser controls when installation is offered.</p>
        </section>
      </main>
    </div>
  );
}
