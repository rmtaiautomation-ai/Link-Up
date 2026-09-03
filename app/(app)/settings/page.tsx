import Link from "next/link";
import type { Metadata } from "next";
import { getAccessState } from "@/lib/auth/access";
import { signOut } from "@/lib/auth/actions";
import { RoleBadge } from "@/components/RoleBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SignOutIcon } from "@/components/icons";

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
    <div className="flex flex-col gap-8">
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
        className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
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
        className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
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
        </div>
      </section>

      <section
        aria-labelledby="settings-appearance"
        className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
        <h2 id="settings-appearance" className="text-lg font-semibold tracking-tight">
          Appearance
        </h2>
        <p className="text-base text-muted">
          The app opens in dark. Choose Light or System (follow your device) if you prefer.
        </p>
        <ThemeToggle />
      </section>

      <section
        aria-labelledby="settings-session"
        className="flex flex-col gap-4 rounded-[var(--radius-panel)] border border-border bg-surface-raised p-5 shadow-[var(--shadow-card)]"
      >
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
