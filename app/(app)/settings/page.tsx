import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { signOut } from "@/lib/auth/actions";
import { RoleBadge } from "@/components/RoleBadge";
import { SignOutIcon } from "@/components/icons";
import { ReadAloudButton } from "@/components/accessibility/ReadAloud";
import { CallNotifications } from "@/components/pwa/CallNotifications";

export const metadata: Metadata = { title: "Settings" };

/**
 * Settings — account details, appearance, and Sign out.
 *
 * These controls used to live in the shell header. The header is gone (the home page is
 * just a grid of cards now), so this is their home. It is deliberately small: no
 * organization or member management yet — that arrives in its own module.
 */
export default async function SettingsPage() {
  const access = await getAccessState();
  if (access.kind !== "allowed") return null; // The layout has already redirected.

  const { viewer, membership } = access;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center gap-1.5 self-start text-base font-medium text-accent hover:underline"
      >
        <span aria-hidden="true">&larr;</span> Home
      </Link>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-lg text-muted">{membership.orgName}</p>
      </header>

      <section
        aria-labelledby="settings-account"
        className="group relative flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
        <div className="absolute top-4 right-4 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <ReadAloudButton textToRead={`Account Settings. Name: ${viewer.fullName ?? viewer.email}.`} />
        </div>
        <h2 id="settings-account" className="text-lg font-semibold tracking-tight">
          Account
        </h2>
        <div className="flex flex-col gap-1">
          <span className="text-base font-medium">{viewer.fullName ?? viewer.email}</span>
          {viewer.fullName && <span className="text-base break-all text-muted">{viewer.email}</span>}
        </div>
        <RoleBadge role={membership.role} />
      </section>

      <section
        aria-labelledby="settings-organization"
        className="group relative flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
        <div className="absolute top-4 right-4 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <ReadAloudButton textToRead="Organization. Who is in Robots Helper, and what teams they belong to." />
        </div>
        <h2 id="settings-organization" className="text-lg font-semibold tracking-tight">
          Organization
        </h2>
        <p className="text-base text-muted">Who is in Robots Helper, and what teams they belong to.</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/people"
            className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong px-4 text-base font-medium hover:bg-surface"
          >
            People
          </Link>
          <Link
            href="/teams"
            className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong px-4 text-base font-medium hover:bg-surface"
          >
            Teams
          </Link>
          {["primary_admin", "administrator"].includes(membership.role) && (
            <Link href="/settings/booking-emails" className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-border-strong px-4 text-base font-medium hover:bg-surface">
              Booking email delivery
            </Link>
          )}
        </div>
      </section>

      <section
        aria-labelledby="settings-appearance"
        className="group relative flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
        <div className="absolute top-4 right-4 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <ReadAloudButton textToRead="Appearance. The app opens in dark mode. Use the light/dark switch at the top of any page to change it." />
        </div>
        <h2 id="settings-appearance" className="text-lg font-semibold tracking-tight">
          Appearance
        </h2>
        <p className="text-base text-muted">
          The app opens in dark. Use the light/dark switch at the top of any page to change
          it.
        </p>
      </section>

      <CallNotifications />

      <section
        aria-labelledby="settings-session"
        className="group relative flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
        <div className="absolute top-4 right-4 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <ReadAloudButton textToRead="Session. Sign out of your account." />
        </div>
        <h2 id="settings-session" className="text-lg font-semibold tracking-tight">
          Session
        </h2>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] border border-border-strong px-4 text-base font-medium hover:bg-surface-raised"
          >
            <SignOutIcon />
            Sign out
          </button>
        </form>
      </section>
    </div>
  );
}
